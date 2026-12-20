/** The home page's words, for its prerendered HTML (spec 022), which must say what the page shows
 * and no more. The talk rows render from here; the hero and About keep their own markup, and a
 * test checks that the page shows each of these lines. */

export const HERO = {
  kicker: 'CS2 glove + knife library',
  heading: 'Find your perfect combo',
  line: 'Gloves and knives that look good together. Pick a side to start.',
}

export const ABOUT = {
  heading: 'About Us',
  title: 'The story behind combo.skin and its mission',
  paragraphs: [
    'COMBO.SKIN is a passion project imagined, built, and maintained by a single developer in my ' +
      'spare time alongside my regular work. What started as a personal tool to find matching glove ' +
      'and knife combinations has grown into something I hope the CS2 community finds useful.',
    "As a solo project, growth depends on community support. I'm actively seeking partnerships with " +
      'skin marketplaces and CS2 content creators to help expand the platform and bring more value to ' +
      'users.',
    "There's a long roadmap of features in the works: price integrations, weapon combos, and plenty " +
      "more I'm keeping under wraps for now. Stay tuned.",
  ],
}

export const TALK = {
  heading: "Want to work together? Let's talk",
  line: "We're looking for skin marketplaces and CS2 creators to work with.",
  rows: [
    { title: 'Submit a Combo', line: "Got a great pair? We'd love to feature it." },
    { title: 'Report a Bug', line: 'Found something broken? Let us know.' },
  ],
}
