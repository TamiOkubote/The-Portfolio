export const CATS = {
  work: { label: 'Work experience', color: '#5b8cff' },
  competition: { label: 'Competitions', color: '#ffb547' },
  hackathon: { label: 'Hackathons', color: '#ff5d73' },
  project: { label: 'Projects', color: '#3ddc97' },
  activity: { label: 'Activities', color: '#c77dff' },
  theme: { label: 'Themes', color: '#f5f1e6' },
  skill: { label: 'Skills', color: '#35d0e0' },
};

export const PROFILE = {
  name: 'Tami Okubote',
  headline: 'Software Engineer DA @ Goldman Sachs — Equity Derivatives',
  sub: 'Ex Mako Trading, G-Research',
  email: 'tamiokubote64@gmail.com',
  linkedin: 'https://www.linkedin.com/in/tami-okubote-8b3087281',
  github: 'https://github.com/TamiOkubote',
};

// Opening statements, taken from the LinkedIn headline and About section.
export const STATEMENTS = [
  { k: 'Now', t: 'Software Engineer, Equity Derivatives at Goldman Sachs.' },
  { k: 'At 18', t: 'Joined Goldman Sachs as an Engineering Degree Apprentice at 18.' },
  { k: 'Team', t: 'Equity Derivatives Structured Products Technology, in Global Banking & Markets.' },
  { k: 'Before', t: 'Ex Mako Trading. Ex G-Research.' },
  { k: 'Curious about', t: 'AI, machine and deep learning, NLP, and lately quantitative finance and financial markets.' },
];

const n = (id, cat, title, o = {}) => ({ id, cat, title, ...o });

export const NODES = [
  // ---- work
  n('gs', 'work', 'Goldman Sachs', {
    role: 'Software Engineering Degree Apprentice, Equity Derivatives Structured Products',
    date: 'Sep 2026 – Present', place: 'London', stat: '2 h → <10 min', statLabel: 'trade booking time',
    points: ['Developed an automated intraday booking system, reducing the time for Trading to book trades from 2 hours to under 10 minutes.',
      'Global Banking & Markets. Joined at 18.'],
    featured: 1,
  }),
  n('mako', 'work', 'Mako Trading', {
    role: 'BCBF Intern, Trading and Technology', date: 'Jun – Jul 2026', place: 'London',
    stat: '1 of 4', statLabel: 'selected from 700+ applicants',
    points: ['Backtested momentum (SMA crossovers), mean reversion (Bollinger Bands) and RSI breakout strategies over 5 years of Apple and NVIDIA data, returning around 230%.',
      'Built macro-event strategy research on Alpaca\'s Trading API, with an execution bot and a live Streamlit dashboard, reviewed by an ex-trader.',
      'Learnt options theory, payoff diagrams, and rotated around trading desks. Played a lot of poker.'],
    featured: 2,
  }),
  n('gresearch', 'work', 'G-Research', {
    role: 'Quant Finance Work Experience', date: 'Aug 2025', place: 'London',
    stat: '1.37', statLabel: 'Sharpe ratio',
    points: ['1 of 17 selected from 900+ applicants.',
      'Programmed a quantitative investment strategy from n-day return signals, moving-average crossovers and volatility filters on 2015–2025 stock data, with spread and fixed fees and stop losses.',
      'Final portfolio value of $430,000: $330,000 profit, a 330% return.'],
    featured: 3,
  }),
  n('amazon', 'work', 'Amazon', {
    role: 'Step Up + Partner Work Experience', date: 'Jun 2025', place: 'City of London',
    stat: '1 of 20', statLabel: 'selected',
    points: ['Learnt and applied zero-shot, few-shot and chain-of-thought prompting for LLMs in Python.',
      'Led a group of 5 to build an AI career-guidance app for 16–24 year olds on PartyRock, presented to 40+ people.'],
    featured: 5,
  }),
  n('microsoft', 'work', 'Microsoft', {
    role: 'Work Experience Programme', date: 'Mar – Apr 2025', place: 'London',
    stat: '26%', statLabel: 'faster orders',
    points: ['Invited as 1 of 8 attendees.',
      'Pitched an AI Tracker business app for fast-food franchises, built on Power Platform with Power BI, Power Automate and Copilot: 26% faster orders, 90 minutes saved per 100 customers.',
      'Presented a portfolio website built with GitHub Copilot, HTML, CSS and JavaScript, coming 3rd.'],
    featured: 6,
  }),
  n('qmul', 'activity', 'Queen Mary University of London', {
    role: 'BSc Computer Science', date: 'Sep 2026 – Aug 2030', place: 'London',
    stat: '1:1', statLabel: 'First Class Honours',
    points: ['Degree apprenticeship alongside Goldman Sachs.', 'Coursework: Fundamentals of Programming; Software Engineering Tools, Techniques & Practices.'],
  }),

  // ---- competitions
  n('viasat', 'competition', 'Viasat “Space for Good”', {
    role: 'UK finalist, 4th place', date: 'Jan – Jul 2025', place: 'London',
    stat: '1 of 16', statLabel: 'UK finalists from 9000+ global entries',
    points: ['Developed and pitched space telecommunications technology to improve life on Earth.',
      '30-minute presentation, including 15 minutes of questions, to 5 judges and an audience of 60+.',
      'Spoke to MPs and members of ESA, Viasat and Lockheed Martin.'],
    featured: 4,
  }),
  n('makocomp', 'competition', 'Mako market-making competition', {
    role: '1st place out of 20', date: 'Jun – Jul 2026', stat: '£20k', statLabel: 'PnL, 1st of 20',
    points: ['Won the mock equities market-making competition with a PnL of £20k.',
      'Tracked the team\'s PnL and net positions with trade-price dispersion, volatility skew, market depth, order-flow and Greek exposure diagnostics.'],
  }),
  n('imc', 'competition', 'IMC Prosperity 4', {
    role: 'Top 15%, Round 1', date: '2026', stat: 'Top 15%', statLabel: 'Round 1',
    points: ['Algorithmic trading in Python: negative weight on a z-score for mean reversion, positive weight on order-book imbalance and microprice deviation.'],
  }),

  // ---- hackathons
  n('computeshield', 'hackathon', 'ComputeShield', {
    role: 'AlgoSoup FDE Hackathon', date: 'December 2026', stat: '1st', statLabel: 'place at AlgoSoup FDE',
    link: 'https://github.com/TamiOkubote/FDE-Algosoup-Hackathon-Princeps-Compute-Track',
    points: ['Won 1st place for a GPU derivatives and financial risk management platform I co-developed in Python, NumPy, SciPy, React, TypeScript and FastAPI.',
      'Modelled 100,000 market scenarios and 1.2 million monthly financial states using Monte Carlo simulations and Ornstein–Uhlenbeck processes. Used West Kite’s REST API to quantify infrastructure risk across 12 geospatial datasets and 8 years of outage data.',
      'Built fixed-for-floating swaps, Asian-style options, VaR and CVaR models. Tested 21 hedge ratios against a $2.85M annual GPU budget.',
      'Cut the simulated probability of exceeding budget by 79.24% (from 21.67% to 4.50%) and average spending in the worst 5% of outcomes by $506,655.'],
  }),
  n('alfrd', 'hackathon', 'Anti-Scalp Tickets', {
    role: 'ALFRD Hackathon — Solana Track', date: 'December 2026', stat: '110%', statLabel: 'resale price cap',
    link: 'https://github.com/TamiOkubote/ALFRD_Solana-Money-that-moves',
    points: ['Built a decentralised ticketing and financial settlement platform for independent live music venues using Rust, TypeScript, React, Anchor and Solana Token-2022.',
      'Developed 2 smart contracts to cap resale prices at 110% of face value, automate USDC escrow and pay artists 50% of resale markups. Transfer hooks block unauthorised peer-to-peer transfers.',
      'Simulated 10,000 market actions using seeded pseudorandom number generation, uniform probability distributions and conditional transaction modelling.',
      'Rejected 100% of 1,431 overpriced listings with zero pricing or payout discrepancies across 694 completed resales.'],
  }),
  n('everesteer', 'hackathon', 'Everesteer Hackathon', {
    role: 'UCL', date: 'Nov 2026', stat: '8%', statLabel: 'average return per round',
    points: ['Built a financial prediction pipeline with LightGBM and Ridge regression models trained on 489,000+ records.',
      'Chronological walk-forward validation with a 20-exped embargo, model weights picked by per-exped Spearman correlation, data integrity tested with pytest.'],
  }),
  n('chessathon', 'hackathon', 'Optiver AI Chessathon', {
    role: 'Imperial College London', date: 'Sep 2026', stat: '62%', statLabel: 'win rate',
    points: ['Chess engine in Python with python-chess: Negamax search, alpha-beta pruning and iterative deepening.',
      'Cached up to 280,000 board evaluations and search entries.'],
  }),
  n('kcl', 'hackathon', 'KCL First-Year Hackathon', {
    role: 'King\'s College London', stat: '56–132', statLabel: 'BPM from an image',
    points: ['Image-analysis app with Python, FastAPI and Pydantic: 9,216 sampled pixels (96 × 96) through RGB analysis, luminance and edge detection.',
      'A Tone.js engine turns the visual characteristics into a personalised 20–30 second composition.'],
  }),

  // ---- projects
  n('f1', 'project', 'F1 Reaction Simulator', {
    role: 'A-level CS NEA', date: 'May – Dec 2025', stat: '70/70', statLabel: 'A-level CS NEA',
    points: ['Euclidean-distance collision detection and pseudorandom target generation across 3 difficulty levels, scaling from 3 to 8 simultaneous targets while cutting target area by 84%.',
      'Linear and polynomial regression, decision trees and probability distributions to analyse and predict reaction times to the millisecond.',
      'Improved reaction time and cognitive function by 20%.'],
  }),
  n('budget', 'project', '“HOW TO BUDGET” app', {
    role: 'Full-stack FinTech platform', date: 'Jul – Aug 2025', stat: '1000+', statLabel: 'users in the first 7 days',
    points: ['Stochastic investment modelling with 1,000-path Monte Carlo simulations, Box–Muller Gaussian sampling and Sharpe ratios over a 10-year horizon.',
      'Serverless REST API and real-time engagement analytics with 6 database indexes.'],
  }),
  n('kinetic', 'project', 'KineticTwin', {
    role: 'Computer-vision hand-motion analysis', date: 'Nov – Dec 2026', stat: '~99%', statLabel: 'signal recovery accuracy',
    link: 'https://github.com/TamiOkubote/Kinetic_Twin',
    points: ['Reconstructs 21 hand landmarks with a 30-frame calibration and 100 ms constant-velocity predictions, on a FastAPI backend.',
      'SciPy Welch spectral analysis, thumb–index tap detection and spatial reaction metrics: recovered 5.965 Hz and 1.9997 taps/s from simulated 6 Hz and 2 taps/s signals.'],
  }),
  n('eartwin', 'project', 'EarTwin', {
    role: 'AI digital twin for wearables (in development)', stat: 'v2', statLabel: 'surrogate models',
    points: ['Models the physical interaction between wearable devices and human anatomy with computational physics, finite element analysis and deep learning.',
      'v2 trains regression and neural-network surrogates on solver data; Monte Carlo sampling and Bayesian, multi-objective optimisation find robust designs.'],
  }),

  // ---- themes
  n('t-quant', 'theme', 'Quantitative finance'),
  n('t-backtest', 'theme', 'Strategy backtesting'),
  n('t-mm', 'theme', 'Market making'),
  n('t-ml', 'theme', 'Machine learning'),
  n('t-llm', 'theme', 'LLMs & prompting'),
  n('t-mc', 'theme', 'Monte Carlo simulation'),
  n('t-cv', 'theme', 'Computer vision'),
  n('t-twin', 'theme', 'Digital twins'),
  n('t-reaction', 'theme', 'Reaction & motion'),
  n('t-pitch', 'theme', 'Pitching & presenting'),
  n('t-search', 'theme', 'Search algorithms'),

  // ---- skills
  ...[
    ['python', 'Python'], ['java', 'Java'], ['slang', 'Slang'], ['js', 'JavaScript'], ['htmlcss', 'HTML / CSS'],
    ['ts', 'TypeScript'], ['react', 'React'], ['numpy', 'NumPy'], ['pandas', 'Pandas'], ['polars', 'Polars'],
    ['plotly', 'Plotly'], ['matplotlib', 'Matplotlib'], ['jupyter', 'Jupyter'], ['streamlit', 'Streamlit'],
    ['alpaca', 'Alpaca API'], ['sklearn', 'scikit-learn'], ['lightgbm', 'LightGBM'], ['scipy', 'SciPy'],
    ['fastapi', 'FastAPI'], ['postgres', 'PostgreSQL / Supabase'], ['tailwind', 'Tailwind CSS'],
    ['power', 'Power Platform'], ['copilot', 'GitHub Copilot'], ['pychess', 'python-chess'], ['tone', 'Tone.js'],
    ['partyrock', 'PartyRock'], ['rust', 'Rust / Anchor'], ['solana', 'Solana Token-2022'],
  ].map(([id, title]) => n('s-' + id, 'skill', title)),
];

// Threads: [a, b, why]. Skill threads are generated from `USES` below.
export const THREADS = [
  ['gs', 'qmul', 'A degree apprenticeship: the BSc runs alongside the role.'],
  ['gs', 't-quant', 'Equity derivatives structured products technology.'],
  ['gs', 'mako', 'Options theory at Mako came right before equity derivatives at Goldman Sachs.'],
  ['mako', 'makocomp', 'The competition ran during the internship.'],
  ['mako', 'gresearch', 'Both turn indicator signals into backtested strategies, a year apart.'],
  ['mako', 't-backtest', 'SMA crossovers, Bollinger Bands and RSI breakouts over a 5-year backtest.'],
  ['mako', 't-quant', 'Pre-university quant trading and technology internship.'],
  ['makocomp', 't-mm', '1st of 20 in mock equities market making.'],
  ['makocomp', 'imc', 'Two trading competitions decided on PnL.'],
  ['imc', 't-mm', 'Order-book imbalance and microprice deviation signals.'],
  ['imc', 't-quant', 'Algorithmic trading with z-score mean reversion.'],
  ['imc', 'mako', 'Mean reversion again, this time live against an order book.'],
  ['gresearch', 't-backtest', 'Crossovers and volatility filters on 2015–2025 data with fees and stop losses.'],
  ['gresearch', 't-quant', 'A quantitative investment strategy with a 1.37 Sharpe ratio.'],
  ['gresearch', 'budget', 'Sharpe ratios in both: one measured, one simulated.'],
  ['budget', 't-mc', '1,000-path Monte Carlo with Box–Muller sampling.'],
  ['budget', 't-quant', 'Stochastic investment modelling over a 10-year horizon.'],
  ['eartwin', 't-mc', 'Monte Carlo sampling to quantify design uncertainty.'],
  ['eartwin', 't-twin', 'A digital twin of wearables against human anatomy.'],
  ['eartwin', 't-ml', 'Neural-network surrogates trained on solver data.'],
  ['eartwin', 'kcl', 'Grew out of translating real-world visual data into computational representations.'],
  ['eartwin', 'kinetic', 'Two digital twins of the body: the ear and the hand.'],
  ['kinetic', 't-twin', 'A calibrated 3D skeletal twin of the hand.'],
  ['kinetic', 't-cv', '21 hand landmarks tracked from a camera.'],
  ['kinetic', 't-reaction', 'Spatial reaction metrics and tap detection.'],
  ['kinetic', 'f1', 'The reaction-testing idea from the NEA, rebuilt with hand tracking.'],
  ['f1', 't-reaction', 'F1 drills to train reaction time.'],
  ['f1', 't-ml', 'Regression and decision trees predicting reaction times.'],
  ['kcl', 't-cv', 'RGB, luminance and edge analysis of 9,216 pixels.'],
  ['everesteer', 't-ml', 'Gradient-boosted and Ridge models on 489,000+ records.'],
  ['everesteer', 't-quant', 'A financial prediction pipeline scored on returns.'],
  ['everesteer', 't-backtest', 'Walk-forward validation with an embargo, the honest way to backtest.'],
  ['everesteer', 'gresearch', 'Both score a model on market data it has not seen.'],
  ['chessathon', 't-search', 'Negamax, alpha-beta pruning and iterative deepening.'],
  ['chessathon', 'everesteer', 'Two hackathons in the first term at university.'],
  ['chessathon', 'kcl', 'First-year hackathons across London universities.'],
  ['chessathon', 'makocomp', 'Optiver and Mako: both market makers, both competitions.'],
  ['amazon', 't-llm', 'Zero-shot, few-shot and chain-of-thought prompting.'],
  ['amazon', 't-pitch', 'Led a group of 5 and presented to 40+ people.'],
  ['amazon', 'microsoft', 'Two AI app builds and pitches in spring and summer 2025.'],
  ['microsoft', 't-llm', 'Copilot and prompt engineering in the build.'],
  ['microsoft', 't-pitch', 'Pitched the AI Tracker to clients and judges.'],
  ['viasat', 't-pitch', '30 minutes in front of 5 judges and 60+ people.'],
  ['viasat', 'microsoft', 'Both ran in early 2025, both ended in a pitch.'],
  ['alfrd', 'budget', 'Two FinTech builds: one for savers, one for gig-goers.'],
  ['alfrd', 'makocomp', 'Price caps and markups: market microstructure, on-chain.'],
  ['computeshield', 'alfrd', 'Two simulated markets: GPU costs and ticket resales.'],
  ['computeshield', 't-mc', '100,000 scenarios for GPU prices and infrastructure risk.'],
  ['computeshield', 't-quant', 'Swaps and Asian-style options to hedge a GPU budget.'],
  ['computeshield', 'mako', 'Applying options theory to the cost of compute.'],
  ['t-ml', 't-llm', 'Same field, different end of it.'],
  ['t-backtest', 't-quant', 'Research before risk.'],
  ['t-mm', 't-quant', 'Pricing both sides of the book.'],
];

export const USES = {
  gs: ['java', 'slang'],
  mako: ['python', 'numpy', 'pandas', 'matplotlib', 'plotly', 'alpaca', 'streamlit', 'jupyter'],
  gresearch: ['python', 'numpy', 'polars', 'pandas', 'plotly', 'jupyter'],
  amazon: ['python', 'partyrock'],
  microsoft: ['power', 'copilot', 'js', 'htmlcss'],
  imc: ['python'],
  everesteer: ['python', 'pandas', 'numpy', 'sklearn', 'lightgbm'],
  chessathon: ['python', 'pychess'],
  kcl: ['python', 'fastapi', 'tone'],
  f1: ['python', 'pandas', 'js', 'htmlcss'],
  budget: ['ts', 'react', 'postgres', 'js', 'tailwind'],
  kinetic: ['python', 'scipy', 'numpy', 'fastapi', 'js', 'htmlcss'],
  computeshield: ['python', 'numpy', 'scipy', 'react', 'ts', 'fastapi'],
  alfrd: ['rust', 'ts', 'react', 'solana'],
};

export function buildGraph() {
  const byId = new Map(NODES.map((x) => [x.id, x]));
  const links = THREADS.map(([a, b, why]) => ({ a, b, why }));
  for (const [id, skills] of Object.entries(USES)) {
    for (const s of skills) links.push({ a: id, b: 's-' + s, why: `Built with ${byId.get('s-' + s).title}.` });
  }
  for (const l of links) if (!byId.has(l.a) || !byId.has(l.b)) throw new Error('bad thread ' + l.a + ' ' + l.b);
  return { nodes: NODES, links, byId };
}
