# The API the app talks to (stats_api.app), on a public HTTPS function URL. Requests are
# authenticated by the API itself with signed session tokens.
# Build the package first: uv run python scripts/build_lambdas.py api

data "archive_file" "api" {
  type        = "zip"
  source_dir  = "${path.module}/../../build/lambda/api"
  output_path = "${path.module}/../../build/lambda/api.zip"
}

resource "aws_iam_role" "api" {
  name               = "${var.project}-api"
  assume_role_policy = data.aws_iam_policy_document.lambda_assume.json
}

resource "aws_iam_role_policy_attachment" "api_logs" {
  role       = aws_iam_role.api.name
  policy_arn = "arn:aws:iam::aws:policy/service-role/AWSLambdaBasicExecutionRole"
}

data "aws_iam_policy_document" "api" {
  statement {
    sid       = "ManageUsers"
    actions   = ["dynamodb:GetItem", "dynamodb:PutItem", "dynamodb:UpdateItem", "dynamodb:DeleteItem"]
    resources = [aws_dynamodb_table.users.arn]
  }

  # The friends leaderboard reads every friend's name and sharing setting at once.
  statement {
    sid       = "ReadFriendUsers"
    actions   = ["dynamodb:BatchGetItem"]
    resources = [aws_dynamodb_table.users.arn]
  }

  # Friendships are written and removed in pairs with TransactWriteItems, which is authorised
  # by the item-level actions it performs (Put, Delete, ConditionCheck).
  statement {
    sid = "ManageFriends"
    actions = [
      "dynamodb:GetItem",
      "dynamodb:PutItem",
      "dynamodb:DeleteItem",
      "dynamodb:Query",
      "dynamodb:ConditionCheckItem",
    ]
    resources = [aws_dynamodb_table.friends.arn]
  }

  # Recently played stores plays the poller hasn't yet, like the poller does.
  statement {
    sid     = "WritePlays"
    actions = ["s3:PutObject"]
    resources = [
      "${aws_s3_bucket.data.arn}/raw/source=api/*",
      "${aws_s3_bucket.data.arn}/listens/user=*/source=api/*",
    ]
  }

  statement {
    sid       = "ReadStats"
    actions   = ["dynamodb:GetItem", "dynamodb:Query", "dynamodb:BatchGetItem"]
    resources = [aws_dynamodb_table.stats.arn]
  }

  # DELETE /me: a user's stat documents and every file of their plays.
  statement {
    sid       = "DeleteAccountStats"
    actions   = ["dynamodb:DeleteItem", "dynamodb:BatchWriteItem"]
    resources = [aws_dynamodb_table.stats.arn]
  }

  # catalog/ is listed too, so a picture not found yet reads as NoSuchKey, not AccessDenied.
  statement {
    sid       = "ListAccountFiles"
    actions   = ["s3:ListBucket"]
    resources = [aws_s3_bucket.data.arn]
    condition {
      test     = "StringLike"
      variable = "s3:prefix"
      values   = ["uploads/user=*", "raw/source=api/user=*", "listens/user=*", "catalog/*", "battle/user=*"]
    }
  }

  statement {
    sid     = "DeleteAccountFiles"
    actions = ["s3:DeleteObject"]
    resources = [
      "${aws_s3_bucket.data.arn}/uploads/user=*",
      "${aws_s3_bucket.data.arn}/raw/source=api/user=*",
      "${aws_s3_bucket.data.arn}/listens/user=*",
      "${aws_s3_bucket.data.arn}/battle/user=*",
    ]
  }

  # POST /battles: both people's plays (stats_api.battles).
  statement {
    sid       = "ReadBattleProfiles"
    actions   = ["s3:GetObject"]
    resources = ["${aws_s3_bucket.data.arn}/battle/user=*"]
  }

  # POST /me/import: the one-time upload form is signed with this role, so it needs to be
  # allowed to write where the form points (each user's own uploads folder).
  statement {
    sid       = "SignHistoryUploads"
    actions   = ["s3:PutObject"]
    resources = ["${aws_s3_bucket.data.arn}/uploads/user=*"]
  }

  # POST /me/pictures: read the shared picture cache, and keep what it looks up (and any
  # back-off from Spotify) in small files for the stats job to merge (stats_api.pictures).
  statement {
    sid     = "ReadPictureCache"
    actions = ["s3:GetObject"]
    resources = [
      "${aws_s3_bucket.data.arn}/catalog/spotify.json",
      "${aws_s3_bucket.data.arn}/catalog/found/*",
    ]
  }

  statement {
    sid       = "KeepFoundPictures"
    actions   = ["s3:PutObject"]
    resources = ["${aws_s3_bucket.data.arn}/catalog/found/*"]
  }

  # POST /me/import/process: run the stats job now for the user who uploaded.
  statement {
    sid       = "StartStats"
    actions   = ["lambda:InvokeFunction"]
    resources = [aws_lambda_function.stats.arn]
  }

  statement {
    sid       = "ReadSettings"
    actions   = ["ssm:GetParameters", "ssm:GetParameter"]
    resources = [local.ssm_arn]
  }
}

resource "aws_iam_role_policy" "api" {
  name   = "api"
  role   = aws_iam_role.api.id
  policy = data.aws_iam_policy_document.api.json
}

resource "aws_cloudwatch_log_group" "api" {
  name              = "/aws/lambda/${var.project}-api"
  retention_in_days = 14
}

resource "aws_lambda_function" "api" {
  function_name    = "${var.project}-api"
  role             = aws_iam_role.api.arn
  runtime          = "python3.12"
  architectures    = ["arm64"]
  handler          = "stats_api.app.handler"
  filename         = data.archive_file.api.output_path
  source_code_hash = data.archive_file.api.output_base64sha256
  # A whole processor (they come with memory): a battle reads both people's whole histories.
  memory_size = 1769
  timeout     = 15

  environment {
    variables = {
      USERS_TABLE    = aws_dynamodb_table.users.name
      STATS_TABLE    = aws_dynamodb_table.stats.name
      FRIENDS_TABLE  = aws_dynamodb_table.friends.name
      DATA_BUCKET    = aws_s3_bucket.data.bucket
      APP_HOSTS      = join(",", var.app_hosts)
      STATS_FUNCTION = aws_lambda_function.stats.function_name
    }
  }

  depends_on = [aws_cloudwatch_log_group.api, aws_iam_role_policy_attachment.api_logs]
}

resource "aws_lambda_function_url" "api" {
  function_name      = aws_lambda_function.api.function_name
  authorization_type = "NONE"
}

# A public function URL needs both permissions. The second only allows invocations that come
# through the URL, not direct calls from other AWS accounts.
resource "aws_lambda_permission" "api_url" {
  statement_id           = "AllowPublicFunctionUrl"
  action                 = "lambda:InvokeFunctionUrl"
  function_name          = aws_lambda_function.api.function_name
  principal              = "*"
  function_url_auth_type = "NONE"
}

resource "aws_lambda_permission" "api_invoke" {
  statement_id             = "AllowPublicInvokeViaUrl"
  action                   = "lambda:InvokeFunction"
  function_name            = aws_lambda_function.api.function_name
  principal                = "*"
  invoked_via_function_url = true
}
