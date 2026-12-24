// The words of "How to use the app" and "What’s coming". Names of buttons and headings go between ** and **,
// and tests/guides.test.mjs checks that the app really has them.
// A picture is ['row', title, details], ['button', label], ['plain', label], ['google', label], ['teams'], ['typed'] or ['result'].
// "more" is the id of another guide that explains a step further, with a way back to that step.

// What the app is for, on the first page: a question, its answer and an icon.
export const features = [
  ['Where do I play?', 'See your rink, your team and who you play against.', 'place'],
  ['Who won?', 'See the results of every rink on your own phone.', 'cup'],
  ['Will it be a fair game?', 'Weaker teams get bonus shots, so everyone has a chance.', 'scales'],
];

export const guides = [
  {
    id: 'start', title: 'Getting started', about: 'Open the app and sign in for the first time', numbered: true,
    intro: 'First, what the app does for you. Then how to get it on your phone.',
    overview: {
      title: 'What you can expect',
      points: [
        ['Before the game', 'You see your rink, your position and who you play with, at home on your own phone.'],
        ['A fair game', 'The app works out bonus shots for the weaker team. A beginner and a strong player can enjoy the same game.'],
        ['After the game', 'You see who won on every rink, and by how much.'],
        ['Over time', 'You see all your games, and how your handicap goes up or down.'],
        ['Almost nothing to do', 'Only the skip types in a score. Everyone else just looks.'],
      ],
    },
    stepsTitle: 'How to start. You do this only once',
    parts: [
      { title: 'Open the app', text: ['Tap the link the club sent you. It works on any phone, tablet or laptop, and in any browser.'] },
      {
        title: 'Put it on your home screen',
        text: [
          'Then you open it like any other app, and never have to look for the link again.',
          'On an iPhone, in Safari: tap the Share button, a square with an arrow pointing up. If you do not see it, tap the three dots first. Then choose “Add to Home Screen”.',
          'On an Android phone, in Chrome: tap the three dots at the top. Then choose “Add to Home screen”.',
          'Now close this page and open the app from its new picture.',
          'Can’t find it? Skip this step. The link always works too.',
        ],
      },
      {
        title: 'Sign in',
        text: ['Tap **Sign in with Google** and choose your own Gmail address. If Google asks for a password, it is your Google password. The club never sees it.'],
        picture: ['google', 'Sign in with Google'],
      },
      {
        title: 'Say who you are',
        text: ['Type your name and surname the way the club writes them. Then tap **Send to the convenor**.'],
        picture: ['button', 'Send to the convenor'],
      },
      {
        title: 'Wait for the convenor',
        text: ['The convenor checks your name and lets you in. This may take a while, so you can close the app. When you come back, tap **Check again**.'],
      },
      { title: 'Make the words bigger, if you like', text: ['On the first screen, look for **Text size** and tap **Larger**.'] },
    ],
  },
  {
    id: 'play', title: 'When you play', about: 'Find your rink, the results and your handicap', numbered: true,
    intro: 'You do not have to fill in anything. The app shows you where to be and how you did.',
    parts: [
      {
        title: 'Find your rink',
        text: ['Open the app and look for **Your rink**. Tap it to see who plays with you and against you.', 'If it is not there, the convenor has not put you in the draw yet.'],
        picture: ['row', 'Rink A1, lead for Teal', 'Saturday morning'],
      },
      {
        title: 'Are you Teal or Gold?',
        text: ['Two teams play on every rink. The app calls one team Teal and the other team Gold. They are only names, so that everyone knows which score belongs to which team.', 'Your rink’s page shows both teams, with your own name in bold.'],
        picture: ['teams'],
      },
      { title: 'Enjoy your game', text: ['After the game, the skip enters the score. You will see it on your rink’s page.'] },
      {
        title: 'See the results',
        text: ['The convenor releases the results when all the scores are in. They then appear on the first screen, under **Results**. The rink with the biggest win is at the top.'],
      },
      {
        title: 'Look at your handicap',
        text: ['On the first screen, tap **My handicap**. You see your games, and every time your handicap changed.'],
        picture: ['row', 'My handicap', 'Now 6.4'],
        more: { id: 'numbers', label: 'How is my handicap worked out?' },
      },
    ],
  },
  {
    id: 'skip', title: 'The skip enters the score', about: 'What to do after the game when you are the skip', numbered: true,
    intro: 'After the game, the skip types the score into the app. That is how everyone gets to see the results. Either skip can do it, and once per rink is enough. In singles, either player can do it.',
    parts: [
      {
        title: 'Open your rink',
        text: ['On the first screen, under **Your rink**, tap your rink.'],
        picture: ['row', 'Rink A1, skip for Teal', 'Saturday morning. Enter the score here'],
      },
      {
        title: 'Type both scores',
        text: ['Type what the scoreboard says. Do not add the bonus shots. The app does that for you.'],
        picture: ['typed'],
      },
      {
        title: 'Save it',
        text: ['Tap **Save score**. When you see a tick and who won, the score is safe.'],
        picture: ['result'],
      },
      {
        title: 'If it says the score is not saved',
        text: ['Do not worry. Your numbers are still there. Keep the app open, walk to where your phone has signal, and tap **Try again**.'],
        picture: ['plain', 'Try again'],
      },
      {
        title: 'Add a photo, if you like',
        text: ['Tap **Add a photo** and take a picture of the scoreboard. It is proof if someone asks about the score later. Only the scoreboard, please. No people.'],
        picture: ['plain', 'Add a photo'],
      },
      {
        title: 'If you made a mistake',
        text: ['Type the right score and tap **Save score** again. Once the convenor has closed the scores, ask the convenor to change it.'],
      },
    ],
  },
  {
    id: 'numbers', title: 'The numbers explained', about: 'Handicaps, bonus shots and who wins',
    intro: 'The app does all the sums. This is what they mean.',
    parts: [
      { title: 'Your handicap', text: ['It shows how strong a player is. Lower is better. The strongest players are 1, and new players start at 10.'] },
      { title: 'Bonus shots', text: [
        'The app adds up the handicaps of the players in each team. The team with the higher total is the weaker team, and gets half of the difference as bonus shots.',
        'For example: Teal adds up to 30 and Gold to 18. The difference is 12, so Teal gets 6 bonus shots.',
      ] },
      {
        title: 'Who wins',
        text: [
          'The bonus shots are added after the game. A team can be behind on the scoreboard and still win.',
          'In our example, Teal scored 17 and Gold scored 21. With the 6 bonus shots, Teal has 23. So Teal won by 2.',
        ],
        picture: ['result'],
      },
      {
        title: 'How your handicap changes',
        text: [
          'If you win, it goes down a little. If you lose, it goes up a little. Each shot you win or lose by counts 0.1.',
          'Teal won by 2, so each Teal player goes down 0.2 and each Gold player goes up 0.2. A Teal player on 6.4 is now on 6.2.',
          'It never changes by more than 1.0 in one game, and it always stays between 1 and 10. If both teams end on the same score, nothing changes.',
        ],
      },
    ],
  },
  {
    id: 'before', title: 'Before a rink day', about: 'Set up the session, make the draw and share it', numbered: true, convenor: true,
    intro: 'This is easiest on a laptop, but a phone works too.',
    parts: [
      {
        title: 'Make a new session',
        text: ['On the first screen, tap **New session**. Fill in the date, the time of day, the game type and the number of ends. Tap a rink to leave it out.'],
        picture: ['button', 'New session'],
      },
      {
        title: 'Put the players in',
        text: ['Tap **Continue to the draw**. In each place, type part of a name and choose the player. Every name is saved straight away.'],
      },
      {
        title: 'Add a visitor',
        text: ['Type the visitor’s full name and choose the line that ends in **as a visitor**. If the app asks for a handicap, type the one you think is fair, from 1 to 10.'],
      },
      { title: 'Check every rink', text: ['Both teams on a rink need the same number of players. If they differ, the app tells you, and that rink does not count.'] },
      {
        title: 'Tell everyone',
        text: ['Open the session and tap **Share the draw**. On a phone, tap **Share** and choose WhatsApp. On a laptop, tap **Copy the message** and paste it in WhatsApp.'],
        picture: ['row', 'Share the draw', 'A message for the club’s WhatsApp group'],
      },
    ],
  },
  {
    id: 'after', title: 'After the games', about: 'Check the scores, submit and release the results', numbered: true, convenor: true,
    intro: 'Members see no results until you release them, so take your time.',
    parts: [
      {
        title: 'Check that all the scores are in',
        text: ['Open the session and tap **Scores**. The skips may have done it already. Tap a rink to type a score or to correct one.'],
        picture: ['row', 'Scores', '11 of 12 rinks with a result'],
      },
      {
        title: 'Look at the new handicaps',
        text: ['Go back to the session and tap **Check and submit**. You see what will change for each player. To change one yourself, tap the player and say why.', 'Was a rink not played? Then you will not see that button. Tap **Handicaps** instead.'],
        picture: ['button', 'Check and submit'],
      },
      {
        title: 'Submit',
        text: ['Tap **Submit and update handicaps**. The skips can no longer change the scores, and every handicap is updated.'],
        picture: ['button', 'Submit and update handicaps'],
      },
      {
        title: 'Release the results',
        text: ['Open **Results** and tap **Release the results**. Now everyone can see them. Then tap **Share the results** to send them to the WhatsApp group.'],
        picture: ['button', 'Release the results'],
      },
      { title: 'If you find a mistake later', text: ['Open the session, tap **Scores** and correct it. The app puts the handicaps right by itself.'] },
    ],
  },
  {
    id: 'people', title: 'Members and players', about: 'Let people in and keep the club list up to date', convenor: true,
    intro: 'Players are everyone on the club list. Members are the people who can open the app.',
    parts: [
      {
        title: 'Let someone in',
        text: ['When someone is waiting, you see it next to **Members**. Tap it and check that you know the person. If the name matches, tap **Approve as** with their name.', 'If it does not match, tap **Find their player** and choose the right one.'],
        picture: ['row', 'Members', '1 waiting for you'],
      },
      { title: 'Add a new player', text: ['Open **Players** and tap **Add a player**. New players start at 10, but you can type another handicap.'] },
      { title: 'Someone leaves the club', text: ['Open the player and tap **Remove from the club list**. Their history is kept. You can bring them back at any time.'] },
      { title: 'Ask someone to help you', text: ['Open **Members**, tap the person and choose **Admin**. An admin can change everything, so choose someone you trust.'] },
      { title: 'Keep a copy', text: ['Open **Reports and settings**, then **Downloads**. You can save the players, sessions and handicaps for Excel.'] },
    ],
  },
];

export const coming = {
  id: 'coming', title: 'What’s coming', about: 'Ideas for later, and how to send yours',
  intro: 'The app can already run a full rink day. These are ideas for later. The club decides if we add them, and which one comes first.',
  parts: [
    {
      title: 'Saving a score without signal',
      text: [
        'Weak signal on the green? You would save the score as usual. Your phone would send it by itself as soon as it has signal again.',
        'For now: the app tells you when a score is not saved. Walk to where you have signal and tap **Try again**.',
      ],
    },
    {
      title: 'Your own WhatsApp message',
      text: [
        'Before a rink day you would get a message with your rink, your position and who you play with. Only if you want it, and only if you give the club your number.',
        'For now: the convenor can share the whole draw in the club’s WhatsApp group.',
      ],
    },
    { title: 'The app in Afrikaans', text: ['You would choose English or Afrikaans, and every screen would follow.'] },
    { title: 'Your idea', text: ['Is something difficult, or missing? Please tell us. That is how we decide what to do next.'] },
  ],
};
