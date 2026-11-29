// The three recordings from the AMI online seminar of 26 November 2026,
// "Regulation, the Law, and Our Asbestos Legacy", and the questions on each.
//
// THIS FILE HOLDS THE ANSWERS. It is imported by _worker.js and never served
// to a browser: the page asks /api/questions, which sends the questions and
// their options with the "correct" field taken out. Marking happens in the
// Worker, so nobody can read the answers out of the page.
//
// Every question is answerable from the speaker's talk alone, not from the
// questions and answers afterwards and not from the chair's introduction.
// "correct" is the position of the right option, counting from 0.

export const EVENT = {
  code: 'ami-seminar-2026-11-26',
  title: 'AMI online seminar, 26 November 2026',
  subtitle: 'Regulation, the Law, and Our Asbestos Legacy',
  pointsPerVideo: 1,
  pointType: 'core',
  passMark: 80,      // per cent, per video
  maxAttempts: 2,    // per video, per email address, as the 2027 scheme allows
  // Steve, 29 November 2026. The end of 28 February in the UK, which is GMT.
  closes: '2027-02-28T23:59:59Z',
  closesText: '28 February 2027',
};

export const VIDEOS = [
  {
    id: 'cherrie',
    title: 'Our asbestos legacy: manage or remove?',
    speaker: 'Professor John Cherrie',
    role: 'Emeritus Professor of Human Health, Heriot-Watt University',
    youtube: 'UYlQKS_a5mQ',
    questions: [
      {
        q: 'Mesothelioma deaths in Great Britain follow the same pattern as asbestos imports, but shifted in time. Roughly how far behind the imports are the deaths?',
        opts: ['About 10 years', 'About 20 years', 'About 40 years', 'About 70 years'],
        correct: 2,
      },
      {
        q: 'What did Professor Cherrie say was most likely responsible for the downturn in mesothelioma deaths seen so far?',
        opts: ['The regulations introduced in 1969', 'The ban on asbestos in 1999', 'The Control of Asbestos Regulations 2012', 'The introduction of the duty to manage in 2004'],
        correct: 0,
      },
      {
        q: 'According to the research he described, by how much does a full face negative pressure respirator reduce a removal worker\'s exposure?',
        opts: ['By about a factor of 2', 'By about a factor of 10', 'By about a factor of 100', 'By more than a factor of 1,000'],
        correct: 3,
      },
      {
        q: 'In his weighting of future risk, which group came out as the most likely main source of future mesothelioma and lung cancer?',
        opts: ['Licensed asbestos removal workers', 'People working in or occupying buildings that contain asbestos', 'People working on contaminated land', 'People exposed to smoke from industrial fires'],
        correct: 1,
      },
      {
        q: 'Compared with leaving asbestos in place until the end of a building\'s life, what did progressive removal over 40 years do to the overall weighting of risk?',
        opts: ['Roughly doubled it', 'Left it about the same', 'Roughly halved it', 'Reduced it to almost nothing'],
        correct: 2,
      },
    ],
  },
  {
    id: 'emery',
    title: 'Corporate manslaughter and asbestos prosecutions: what we are seeing',
    speaker: 'George Emery',
    role: 'Senior Associate, Crime and Regulatory team, Kennedys Law LLP',
    youtube: 'cPoT30aDXHo',
    questions: [
      {
        q: 'How many mesothelioma deaths were recorded in Great Britain in 2024?',
        opts: ['503', '2,146', '4,000', '5,000'],
        correct: 1,
      },
      {
        q: 'Can HSE take enforcement action over asbestos where nobody has been diagnosed with an illness?',
        opts: [
          'No, an injury or diagnosis is needed first',
          'Only if a worker makes a complaint',
          'Yes, the focus is on the risk the breach created, such as the likelihood of fibres being released and how many people could have been exposed',
          'Only after a fatal incident',
        ],
        correct: 2,
      },
      {
        q: 'How many targeted asbestos inspections does HSE\'s business plan for 2026 to 2027 say it will carry out?',
        opts: ['80', '358', '800', '2,500'],
        correct: 2,
      },
      {
        q: 'In the Cavendish Winchester case, about 10 tonnes of asbestos insulating board was removed by an unlicensed contractor. What sentence did director Stephen Davies receive?',
        opts: ['A fine only', 'A four month sentence, suspended for 12 months', 'Community service', 'An immediate custodial sentence of eight months'],
        correct: 3,
      },
      {
        q: 'What does the new senior management test introduced by the Crime and Policing Act 2026 do?',
        opts: [
          'Makes a company guilty of an offence committed by a senior manager acting within their authority, widening who counts beyond the board to roles such as operational or area managers',
          'Limits corporate liability to offences committed by the board of directors',
          'Abolishes the offence of corporate manslaughter',
          'Caps the fine for corporate manslaughter',
        ],
        correct: 0,
      },
    ],
  },
  {
    id: 'lord',
    title: 'HSE update: the CAR 2012 consultation response and leak testing guidance',
    speaker: 'Sam Lord',
    role: 'Principal Specialist Inspector, Health and Safety Executive',
    youtube: 'aq1vk9YhhWw',
    questions: [
      {
        q: 'According to the Approved Code of Practice to Regulation 16, where must a leak test always be carried out?',
        opts: [
          'Only at the airlock',
          'Around the discharge point where the negative pressure unit vents inside the building',
          'Only at stage 4 of the clearance',
          'Only where the client asks for one',
        ],
        correct: 1,
      },
      {
        q: 'If a licensed contractor decides that leak testing is not needed on a job, what should they do?',
        opts: [
          'Nothing, as no test means nothing to record',
          'Ask HSE for written permission',
          'Record that decision in the plan of work',
          'Tell the analyst only on the day',
        ],
        correct: 2,
      },
      {
        q: 'What proportion of respondents to the consultation agreed or strongly agreed with the proposal on the independence of the four stage clearance?',
        opts: ['12%', '50%', '71%', '92%'],
        correct: 2,
      },
      {
        q: 'The amendment regulations came into force on 25 November 2026. When does the rule that a licensed contractor cannot appoint the four stage clearance analyst have to be met?',
        opts: ['Immediately, from 25 November 2026', 'From 1 January 2027', 'After a one year transition, from November 2027', 'From April 2028'],
        correct: 2,
      },
      {
        q: 'Does the regulatory change affect who may appoint an analyst for leak testing?',
        opts: [
          'Yes, the client must now appoint every analyst on the job',
          'No, it applies only to the appointment of the four stage clearance analyst',
          'Yes, leak testing must now be done by a second, separate analyst',
          'Yes, the contractor may no longer carry out or arrange any air monitoring',
        ],
        correct: 1,
      },
    ],
  },
];
