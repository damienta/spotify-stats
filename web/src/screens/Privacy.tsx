import { ExternalLink, LegalPage, Part } from '@/components/Legal'

/** Plain-English privacy page at /privacy, readable without logging in. */
export function Privacy() {
  return (
    <LegalPage
      title="Privacy"
      intro="What Stats keeps about you, why, and how to remove it."
      updated="25 December 2026"
    >
      <Part title="What we read from Spotify">
        <p>
          When you log in, Spotify asks you to let Stats see your profile name and what you've
          recently played. That's all it can do: it can't play music, change playlists or see your
          email or payment details.
        </p>
      </Part>

      <Part title="What we store">
        <ul className="list-disc space-y-1 pl-5">
          <li>Your Spotify user ID and display name.</li>
          <li>
            The keys Spotify gives us to fetch your recent plays (about every 20 minutes), so your
            history keeps growing while you're away.
          </li>
          <li>Your plays (track, artist, album, when, for how long) and the stats made from them.</li>
          <li>Your battles with friends and Average Joe: the rounds, your guesses and the results.</li>
        </ul>
        <p>
          It's kept on Amazon Web Services in Stockholm, Sweden, encrypted at rest. Only you, and
          friends you add (below), can see your stats. We don't sell or share your data, show ads or
          use tracking cookies.
        </p>
      </Part>

      <Part title="Friends">
        <p>
          You only have friends if you both agree: someone types or scans your friend code and
          sends a request, and you accept it (or the other way round). Once you're friends, each
          of you can see the other's:
        </p>
        <ul className="list-disc space-y-1 pl-5">
          <li>display name;</li>
          <li>top 10 artists and tracks of the last 4 weeks (names and pictures, not play counts);</li>
          <li>minutes listened this week, and current streak;</li>
          <li>
            a taste match worked out from both of your top artists of the last 12 months, with the
            artists you share and their top artists you haven't played.
          </li>
        </ul>
        <p>
          Friends can also start a <strong className="text-white">battle</strong> with you at any
          time, without asking first. It compares your two listening histories in a few random
          rounds, which you each guess the answers to. A round can show how many hours or plays you've given any artist, song or album,
          when you listen (your usual first play of the day, say, or how much you play after
          midnight), how old your music is, and your habits, such as your longest session and its date, with a few of the
          artists, songs or albums behind it. If you've both uploaded your Spotify history, it can
          also show when you first played an artist, how long you left them, and how often you skip. You both keep the result, and see how many points the other
          got. If one of you removes the other, or deletes their account, it's deleted for both.
        </p>
        <p>
          Friends can't browse your history or see your recent plays: outside a battle's rounds they
          see only what's listed above. Average Joe, the bot you can battle, isn't a real person;
          his listening is made up, partly from artists and songs you play, and nobody else sees it.
        </p>
        <p>
          Turn off <strong className="text-white">Share my listening with friends</strong> in
          Settings to hide all of it, battles included. You can remove a friend at any time, and get a new friend code in Settings to
          stop your old one working. Someone with your code sees only your display name until you
          accept them; nobody can search for you.
        </p>
      </Part>

      <Part title="In your browser">
        <p>
          Your login and display settings (text size, time unit, contrast, animations,
          home city) are saved in this browser only.
        </p>
      </Part>

      <Part title="Gigs">
        <p>
          To find concerts we send Ticketmaster artist names only, never anything about you. Ticket links go to Ticketmaster, whose own privacy policy applies there.
        </p>
      </Part>

      <Part title="Genres and fame in battles">
        <p>
          To find out what kind of music an artist makes and how well known they are, we send Wikidata
          and Wikipedia artist IDs and names only, never anything about you.
        </p>
      </Part>

      <Part title="Deleting your data">
        <p>
          In Settings, <strong className="text-white">Delete my data</strong> removes your account,
          every play, all your stats, your friendships and your battles straight away. To stop Stats reading your Spotify too,
          remove it at{' '}
          <ExternalLink href="https://www.spotify.com/account/apps/">spotify.com/account/apps</ExternalLink>
          .
        </p>
      </Part>

      <Part title="Questions">
        <p>
          Stats is a personal project, not made by or affiliated with Spotify. Ask anything on{' '}
          <ExternalLink href="https://github.com/damienta/spotify-stats/issues">GitHub</ExternalLink>
          .
        </p>
      </Part>
    </LegalPage>
  )
}
