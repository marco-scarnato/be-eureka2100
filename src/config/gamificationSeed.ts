import {
	TIER_DEFAULT_POINTS,
	type AchievementCategory,
	type AchievementRuleType,
	type AchievementTier
} from '../lib/gamificationRules.js';

export interface SeedAvatarDefinition {
	slug: string;
	nameIt: string;
	nameEn: string;
	stereotypeIt: string;
	stereotypeEn: string;
	assetPath: string;
	accentColor: string;
	unlockAchievementSlug: string | null;
	sortOrder: number;
}

export interface SeedAchievementDefinition {
	slug: string;
	category: AchievementCategory;
	tier: AchievementTier;
	points: number;
	gameId: string | null;
	mode: string | null;
	ruleType: AchievementRuleType;
	threshold: number;
	titleIt: string;
	titleEn: string;
	descriptionIt: string;
	descriptionEn: string;
	iconKey: string;
	rewardAvatarId: string | null;
	isSecret: boolean;
	sortOrder: number;
}

export const SEED_AVATARS: readonly SeedAvatarDefinition[] = [
	// 14 base free avatars
	{
		slug: 'wolf-cool',
		nameIt: 'Lupo da Duro',
		nameEn: 'Cool Wolf',
		stereotypeIt: 'Occhiali scuri, giubbotto in pelle e calma glaciale',
		stereotypeEn: 'Dark shades, leather jacket and ice-cold swagger',
		assetPath: '/avatars/wolf-cool.webp',
		accentColor: '#38bdf8',
		unlockAchievementSlug: null,
		sortOrder: 10
	},
	{
		slug: 'sheep-nerd',
		nameIt: 'Pecorella Secchiona',
		nameEn: 'Nerdy Sheep',
		stereotypeIt: 'Occhiali spessi, papillon e media del dieci',
		stereotypeEn: 'Thick glasses, bow tie and straight-A vibes',
		assetPath: '/avatars/sheep-nerd.webp',
		accentColor: '#a78bfa',
		unlockAchievementSlug: null,
		sortOrder: 20
	},
	{
		slug: 'fox-hacker',
		nameIt: 'Volpe Hacker',
		nameEn: 'Hacker Fox',
		stereotypeIt: 'Cappuccio nero e riflessi di terminale negli occhi',
		stereotypeEn: 'Dark hoodie and glowing terminal reflections',
		assetPath: '/avatars/fox-hacker.webp',
		accentColor: '#22d3ee',
		unlockAchievementSlug: null,
		sortOrder: 30
	},
	{
		slug: 'cat-snob',
		nameIt: 'Gatto Aristocratico',
		nameEn: 'Posh Cat',
		stereotypeIt: 'Monocolo dorato e giudizio silenzioso su ogni mossa',
		stereotypeEn: 'Golden monocle and quiet aristocratic judgment',
		assetPath: '/avatars/cat-snob.webp',
		accentColor: '#f59e0b',
		unlockAchievementSlug: null,
		sortOrder: 40
	},
	{
		slug: 'bulldog-coach',
		nameIt: 'Bulldog Allenatore',
		nameEn: 'Coach Bulldog',
		stereotypeIt: 'Fischietto al collo, cappellino e zero scuse',
		stereotypeEn: 'Whistle ready, cap on and zero excuses',
		assetPath: '/avatars/bulldog-coach.webp',
		accentColor: '#ef4444',
		unlockAchievementSlug: null,
		sortOrder: 50
	},
	{
		slug: 'owl-professor',
		nameIt: 'Gufo Professore',
		nameEn: 'Professor Owl',
		stereotypeIt: 'Giacca in tweed e risposta pronta per ogni quiz',
		stereotypeEn: 'Tweed jacket and an encyclopedia in memory',
		assetPath: '/avatars/owl-professor.webp',
		accentColor: '#818cf8',
		unlockAchievementSlug: null,
		sortOrder: 60
	},
	{
		slug: 'raccoon-bandit',
		nameIt: 'Procione Furbetto',
		nameEn: 'Sneaky Raccoon',
		stereotypeIt: 'Berretto calato e ghigno da asso della strategia',
		stereotypeEn: 'Beanie pulled low and a cheeky mastermind grin',
		assetPath: '/avatars/raccoon-bandit.webp',
		accentColor: '#94a3b8',
		unlockAchievementSlug: null,
		sortOrder: 70
	},
	{
		slug: 'shiba-gamer',
		nameIt: 'Shiba Pro-Gamer',
		nameEn: 'Pro-Gamer Shiba',
		stereotypeIt: 'Cuffie neon e riflessi da campione arcade',
		stereotypeEn: 'Neon headset and pure arcade speedrun energy',
		assetPath: '/avatars/shiba-gamer.webp',
		accentColor: '#fb923c',
		unlockAchievementSlug: null,
		sortOrder: 80
	},
	{
		slug: 'penguin-barista',
		nameIt: 'Pinguino Bartender',
		nameEn: 'Mixologist Penguin',
		stereotypeIt: 'Papillon impeccabile e shaker sempre in mano',
		stereotypeEn: 'Crisp bow tie and cocktail shaker at the ready',
		assetPath: '/avatars/penguin-barista.webp',
		accentColor: '#c9a24b',
		unlockAchievementSlug: null,
		sortOrder: 90
	},
	{
		slug: 'frog-zen',
		nameIt: 'Rana Zen',
		nameEn: 'Zen Frog',
		stereotypeIt: 'Calma olimpica anche con un solo tentativo rimasto',
		stereotypeEn: 'Olympic calm even on the very last guess',
		assetPath: '/avatars/frog-zen.webp',
		accentColor: '#34d399',
		unlockAchievementSlug: null,
		sortOrder: 100
	},
	{
		slug: 'bunny-punk',
		nameIt: 'Coniglio Punk',
		nameEn: 'Punk Bunny',
		stereotypeIt: 'Cresta magenta e spirito ribelle anti-convenzioni',
		stereotypeEn: 'Neon magenta mohawk and rule-breaking attitude',
		assetPath: '/avatars/bunny-punk.webp',
		accentColor: '#f472b6',
		unlockAchievementSlug: null,
		sortOrder: 110
	},
	{
		slug: 'bear-chef',
		nameIt: 'Orso Chef',
		nameEn: 'Chef Bear',
		stereotypeIt: 'Cappello bianco e mani esperte da maestro gourmet',
		stereotypeEn: 'Tall toque hat and warm gourmet masterenergy',
		assetPath: '/avatars/bear-chef.webp',
		accentColor: '#fbbf24',
		unlockAchievementSlug: null,
		sortOrder: 120
	},
	{
		slug: 'duck-detective',
		nameIt: 'Papero Detective',
		nameEn: 'Detective Duck',
		stereotypeIt: 'Impermeabile beige e lente sempre sul prossimo indizio',
		stereotypeEn: 'Trench coat on, magnifying glass on every clue',
		assetPath: '/avatars/duck-detective.webp',
		accentColor: '#60a5fa',
		unlockAchievementSlug: null,
		sortOrder: 130
	},
	{
		slug: 'hamster-ceo',
		nameIt: 'Criceto Manager',
		nameEn: 'Startup Hamster',
		stereotypeIt: 'Cravatta perfetta, doppio espresso e mille slide',
		stereotypeEn: 'Sharp tie, double espresso and tight deadlines',
		assetPath: '/avatars/hamster-ceo.webp',
		accentColor: '#2dd4bf',
		unlockAchievementSlug: null,
		sortOrder: 140
	},
	// 6 rare unlockable avatars
	{
		slug: 'lion-emperor',
		nameIt: 'Leone Imperatore',
		nameEn: 'Emperor Lion',
		stereotypeIt: 'Raro · Corona d’alloro per 30 giorni consecutivi',
		stereotypeEn: 'Rare · Laurel crown for a 30-day streak',
		assetPath: '/avatars/lion-emperor.webp',
		accentColor: '#facc15',
		unlockAchievementSlug: 'streak-any-30',
		sortOrder: 210
	},
	{
		slug: 'phoenix-daily',
		nameIt: 'Fenice Quotidiana',
		nameEn: 'Daily Phoenix',
		stereotypeIt: 'Raro · Piume infuocate per 7 giorni en-plein daily',
		stereotypeEn: 'Rare · Blazing plumage for 7 full daily sweeps',
		assetPath: '/avatars/phoenix-daily.webp',
		accentColor: '#38bdf8',
		unlockAchievementSlug: 'streak-all-dailies-7',
		sortOrder: 220
	},
	{
		slug: 'octopus-polymath',
		nameIt: 'Polpo Genio',
		nameEn: 'Polymath Octopus',
		stereotypeIt: 'Raro · Maestro eclettico che ha provato tutti i 14 giochi',
		stereotypeEn: 'Rare · Polymath genius who played all 14 games',
		assetPath: '/avatars/octopus-polymath.webp',
		accentColor: '#2dd4bf',
		unlockAchievementSlug: 'explorer-games-14',
		sortOrder: 230
	},
	{
		slug: 'chameleon-wordsmith',
		nameIt: 'Camaleonte Enigmista',
		nameEn: 'Wordsmith Chameleon',
		stereotypeIt: 'Raro · Stratega delle parole da 800+ pt a Wordle Daily',
		stereotypeEn: 'Rare · Wordsmith scoring 800+ on Daily Wordle',
		assetPath: '/avatars/chameleon-wordsmith.webp',
		accentColor: '#34d399',
		unlockAchievementSlug: 'score-wordle-daily-800',
		sortOrder: 240
	},
	{
		slug: 'gorilla-arcade',
		nameIt: 'Gorilla Arcade',
		nameEn: 'Arcade Gorilla',
		stereotypeIt: 'Raro · Visiera neon per chi supera 10.000 pt a Tetromix',
		stereotypeEn: 'Rare · Synthwave legend scoring 10,000+ in Tetromix',
		assetPath: '/avatars/gorilla-arcade.webp',
		accentColor: '#f97316',
		unlockAchievementSlug: 'score-tetromix-marathon-10000',
		sortOrder: 250
	},
	{
		slug: 'dragon-legend',
		nameIt: 'Drago Leggenda 2100',
		nameEn: '2100 Legend Dragon',
		stereotypeIt: 'Raro · Armatura olografica per 100 partite completate',
		stereotypeEn: 'Rare · Holographic legend for 100 completed games',
		assetPath: '/avatars/dragon-legend.webp',
		accentColor: '#c084fc',
		unlockAchievementSlug: 'milestone-matches-100',
		sortOrder: 260
	}
] as const;

function scoreAchievement(
	gameId: string,
	mode: string,
	threshold: number,
	tier: AchievementTier,
	titleIt: string,
	titleEn: string,
	descriptionIt: string,
	descriptionEn: string,
	sortOrder: number,
	opts?: { iconKey?: string; rewardAvatarId?: string | null; slug?: string; isSecret?: boolean }
): SeedAchievementDefinition {
	return {
		slug: opts?.slug ?? `score-${gameId}-${mode}-${threshold}`,
		category: 'game_score',
		tier,
		points: TIER_DEFAULT_POINTS[tier],
		gameId,
		mode,
		ruleType: 'mode_score_gte',
		threshold,
		titleIt,
		titleEn,
		descriptionIt,
		descriptionEn,
		iconKey: opts?.iconKey ?? 'trophy',
		rewardAvatarId: opts?.rewardAvatarId ?? null,
		isSecret: Boolean(opts?.isSecret),
		sortOrder
	};
}

export const SEED_ACHIEVEMENTS: readonly SeedAchievementDefinition[] = [
	// --- Daily Streak (any game) ---
	{
		slug: 'streak-any-1',
		category: 'daily_streak',
		tier: 'bronze',
		points: TIER_DEFAULT_POINTS.bronze,
		gameId: null,
		mode: null,
		ruleType: 'streak_any_game',
		threshold: 1,
		titleIt: 'Prima Scintilla',
		titleEn: 'First Spark',
		descriptionIt: 'Completa la tua prima partita giornaliera su Eureka 2100!.',
		descriptionEn: 'Complete your first daily match on Eureka 2100!.',
		iconKey: 'flame',
		rewardAvatarId: null,
		isSecret: false,
		sortOrder: 10
	},
	{
		slug: 'streak-any-3',
		category: 'daily_streak',
		tier: 'bronze',
		points: TIER_DEFAULT_POINTS.bronze,
		gameId: null,
		mode: null,
		ruleType: 'streak_any_game',
		threshold: 3,
		titleIt: 'Ritmo Costante',
		titleEn: 'Steady Rhythm',
		descriptionIt: 'Gioca almeno una partita per 3 giorni consecutivi.',
		descriptionEn: 'Play at least one game for 3 days in a row.',
		iconKey: 'flame',
		rewardAvatarId: null,
		isSecret: false,
		sortOrder: 20
	},
	{
		slug: 'streak-any-7',
		category: 'daily_streak',
		tier: 'silver',
		points: TIER_DEFAULT_POINTS.silver,
		gameId: null,
		mode: null,
		ruleType: 'streak_any_game',
		threshold: 7,
		titleIt: 'Settimana di Fuoco',
		titleEn: 'On Fire Week',
		descriptionIt: 'Mantieni una serie attiva di 7 giorni consecutivi.',
		descriptionEn: 'Keep an active streak going for 7 consecutive days.',
		iconKey: 'flame',
		rewardAvatarId: null,
		isSecret: false,
		sortOrder: 30
	},
	{
		slug: 'streak-any-14',
		category: 'daily_streak',
		tier: 'silver',
		points: TIER_DEFAULT_POINTS.silver,
		gameId: null,
		mode: null,
		ruleType: 'streak_any_game',
		threshold: 14,
		titleIt: 'Costanza d’Acciaio',
		titleEn: 'Iron Consistency',
		descriptionIt: 'Gioca almeno una partita ogni giorno per 2 settimane.',
		descriptionEn: 'Play at least one game every day for 2 straight weeks.',
		iconKey: 'flame',
		rewardAvatarId: null,
		isSecret: false,
		sortOrder: 40
	},
	{
		slug: 'streak-any-30',
		category: 'daily_streak',
		tier: 'gold',
		points: TIER_DEFAULT_POINTS.gold,
		gameId: null,
		mode: null,
		ruleType: 'streak_any_game',
		threshold: 30,
		titleIt: 'Mese Ininterrotto',
		titleEn: 'Unbroken Month',
		descriptionIt: 'Raggiungi 30 giorni consecutivi su Eureka 2100!. Sblocca Leone Imperatore.',
		descriptionEn: 'Reach a 30-day streak on Eureka 2100!. Unlocks Emperor Lion.',
		iconKey: 'crown',
		rewardAvatarId: 'lion-emperor',
		isSecret: false,
		sortOrder: 50
	},
	{
		slug: 'streak-any-100',
		category: 'daily_streak',
		tier: 'platinum',
		points: TIER_DEFAULT_POINTS.platinum,
		gameId: null,
		mode: null,
		ruleType: 'streak_any_game',
		threshold: 100,
		titleIt: 'Centurione 2100',
		titleEn: 'Centurion 2100',
		descriptionIt: '100 giorni consecutivi giocati senza mai saltarne uno.',
		descriptionEn: '100 consecutive days played without missing a beat.',
		iconKey: 'crown',
		rewardAvatarId: null,
		isSecret: true,
		sortOrder: 60
	},

	// --- All-Dailies Sweep Streak ---
	{
		slug: 'streak-all-dailies-1',
		category: 'all_dailies_streak',
		tier: 'silver',
		points: TIER_DEFAULT_POINTS.silver,
		gameId: null,
		mode: null,
		ruleType: 'streak_all_dailies',
		threshold: 1,
		titleIt: 'En-Plein del Giorno',
		titleEn: 'Daily Full Sweep',
		descriptionIt: 'Completa tutte e 6 le sfide giornaliere nella stessa giornata.',
		descriptionEn: 'Complete all 6 daily challenges on the same day.',
		iconKey: 'crown',
		rewardAvatarId: null,
		isSecret: false,
		sortOrder: 110
	},
	{
		slug: 'streak-all-dailies-3',
		category: 'all_dailies_streak',
		tier: 'gold',
		points: TIER_DEFAULT_POINTS.gold,
		gameId: null,
		mode: null,
		ruleType: 'streak_all_dailies',
		threshold: 3,
		titleIt: 'Tripletta Quotidiana',
		titleEn: 'Daily Hat-Trick',
		descriptionIt: 'Completa tutte le sfide giornaliere per 3 giorni di fila.',
		descriptionEn: 'Complete every daily challenge for 3 days in a row.',
		iconKey: 'crown',
		rewardAvatarId: null,
		isSecret: false,
		sortOrder: 120
	},
	{
		slug: 'streak-all-dailies-7',
		category: 'all_dailies_streak',
		tier: 'platinum',
		points: TIER_DEFAULT_POINTS.platinum,
		gameId: null,
		mode: null,
		ruleType: 'streak_all_dailies',
		threshold: 7,
		titleIt: 'Settimana En-Plein',
		titleEn: 'Perfect Sweep Week',
		descriptionIt:
			'Tutte le sfide giornaliere per 7 giorni consecutivi. Sblocca Fenice Quotidiana.',
		descriptionEn: 'Every daily challenge for 7 consecutive days. Unlocks Daily Phoenix.',
		iconKey: 'spark',
		rewardAvatarId: 'phoenix-daily',
		isSecret: false,
		sortOrder: 130
	},
	{
		slug: 'daily-sweeps-30',
		category: 'all_dailies_streak',
		tier: 'platinum',
		points: TIER_DEFAULT_POINTS.platinum,
		gameId: null,
		mode: null,
		ruleType: 'daily_sweep_count',
		threshold: 30,
		titleIt: 'Signore delle Daily',
		titleEn: 'Lord of Dailies',
		descriptionIt: 'Totalizza 30 giornate En-Plein complessive (non serve consecutive).',
		descriptionEn: 'Achieve 30 total full daily sweeps across any days.',
		iconKey: 'star',
		rewardAvatarId: null,
		isSecret: false,
		sortOrder: 140
	},

	// --- Platform Milestones ---
	{
		slug: 'explorer-games-3',
		category: 'platform_milestone',
		tier: 'bronze',
		points: TIER_DEFAULT_POINTS.bronze,
		gameId: null,
		mode: null,
		ruleType: 'distinct_games_played_gte',
		threshold: 3,
		titleIt: 'Esploratore Curioso',
		titleEn: 'Curious Explorer',
		descriptionIt: 'Prova almeno 3 giochi diversi su Eureka 2100!.',
		descriptionEn: 'Try at least 3 different games on Eureka 2100!.',
		iconKey: 'compass',
		rewardAvatarId: null,
		isSecret: false,
		sortOrder: 210
	},
	{
		slug: 'explorer-games-7',
		category: 'platform_milestone',
		tier: 'silver',
		points: TIER_DEFAULT_POINTS.silver,
		gameId: null,
		mode: null,
		ruleType: 'distinct_games_played_gte',
		threshold: 7,
		titleIt: 'Giocatore Eclettico',
		titleEn: 'Eclectic Player',
		descriptionIt: 'Completa almeno una partita in 7 giochi diversi.',
		descriptionEn: 'Complete at least one match across 7 different games.',
		iconKey: 'compass',
		rewardAvatarId: null,
		isSecret: false,
		sortOrder: 220
	},
	{
		slug: 'explorer-games-14',
		category: 'platform_milestone',
		tier: 'gold',
		points: TIER_DEFAULT_POINTS.gold,
		gameId: null,
		mode: null,
		ruleType: 'distinct_games_played_gte',
		threshold: 14,
		titleIt: 'Poliedrico 2100',
		titleEn: 'Polymath 2100',
		descriptionIt: 'Gioca a tutti i 14 titoli del catalogo. Sblocca Polpo Genio.',
		descriptionEn: 'Play all 14 games in the catalog. Unlocks Polymath Octopus.',
		iconKey: 'compass',
		rewardAvatarId: 'octopus-polymath',
		isSecret: false,
		sortOrder: 230
	},
	{
		slug: 'milestone-matches-10',
		category: 'platform_milestone',
		tier: 'bronze',
		points: TIER_DEFAULT_POINTS.bronze,
		gameId: null,
		mode: null,
		ruleType: 'total_matches_gte',
		threshold: 10,
		titleIt: 'Riscaldamento',
		titleEn: 'Warming Up',
		descriptionIt: 'Completa 10 partite complessive sulla piattaforma.',
		descriptionEn: 'Complete 10 total matches on the platform.',
		iconKey: 'gamepad',
		rewardAvatarId: null,
		isSecret: false,
		sortOrder: 240
	},
	{
		slug: 'milestone-matches-50',
		category: 'platform_milestone',
		tier: 'silver',
		points: TIER_DEFAULT_POINTS.silver,
		gameId: null,
		mode: null,
		ruleType: 'total_matches_gte',
		threshold: 50,
		titleIt: 'Giocatore Assiduo',
		titleEn: 'Dedicated Player',
		descriptionIt: 'Completa 50 partite complessive sulla piattaforma.',
		descriptionEn: 'Complete 50 total matches on the platform.',
		iconKey: 'gamepad',
		rewardAvatarId: null,
		isSecret: false,
		sortOrder: 250
	},
	{
		slug: 'milestone-matches-100',
		category: 'platform_milestone',
		tier: 'gold',
		points: TIER_DEFAULT_POINTS.gold,
		gameId: null,
		mode: null,
		ruleType: 'total_matches_gte',
		threshold: 100,
		titleIt: 'Cento Partite',
		titleEn: 'Century Club',
		descriptionIt: 'Taglia il traguardo delle 100 partite. Sblocca Drago Leggenda 2100.',
		descriptionEn: 'Complete 100 matches. Unlocks 2100 Legend Dragon.',
		iconKey: 'shield',
		rewardAvatarId: 'dragon-legend',
		isSecret: false,
		sortOrder: 260
	},
	{
		slug: 'milestone-matches-250',
		category: 'platform_milestone',
		tier: 'platinum',
		points: TIER_DEFAULT_POINTS.platinum,
		gameId: null,
		mode: null,
		ruleType: 'total_matches_gte',
		threshold: 250,
		titleIt: 'Instancabile',
		titleEn: 'Unstoppable',
		descriptionIt: 'Completa ben 250 partite su Eureka 2100!.',
		descriptionEn: 'Complete a massive 250 matches on Eureka 2100!.',
		iconKey: 'shield',
		rewardAvatarId: null,
		isSecret: true,
		sortOrder: 270
	},
	{
		slug: 'active-days-15',
		category: 'platform_milestone',
		tier: 'silver',
		points: TIER_DEFAULT_POINTS.silver,
		gameId: null,
		mode: null,
		ruleType: 'total_active_days',
		threshold: 15,
		titleIt: 'Ospite Fedele',
		titleEn: 'Loyal Regular',
		descriptionIt: 'Gioca in 15 giornate distinte (anche non consecutive).',
		descriptionEn: 'Play on 15 different days (non-consecutive allowed).',
		iconKey: 'medal',
		rewardAvatarId: null,
		isSecret: false,
		sortOrder: 280
	},
	{
		slug: 'active-days-60',
		category: 'platform_milestone',
		tier: 'gold',
		points: TIER_DEFAULT_POINTS.gold,
		gameId: null,
		mode: null,
		ruleType: 'total_active_days',
		threshold: 60,
		titleIt: 'Colonna della Community',
		titleEn: 'Community Pillar',
		descriptionIt: 'Presente su Eureka 2100! in 60 giornate diverse.',
		descriptionEn: 'Active on Eureka 2100! across 60 different days.',
		iconKey: 'medal',
		rewardAvatarId: null,
		isSecret: false,
		sortOrder: 290
	},

	// --- Game Score Achievements: ALL 14 GAMES ---
	// 1. Cocktail Guesser
	scoreAchievement(
		'cocktail-guesser',
		'easy',
		300,
		'bronze',
		'Barista Principiante',
		'Rookie Bartender',
		'Raggiungi 300 pt in Cocktail Guesser (Semplice).',
		'Score 300 pts in Cocktail Guesser (Easy).',
		1001,
		{ iconKey: 'star' }
	),
	scoreAchievement(
		'cocktail-guesser',
		'easy',
		600,
		'silver',
		'Mano Fermissima',
		'Steady Shaker',
		'Raggiungi 600 pt in Cocktail Guesser (Semplice).',
		'Score 600 pts in Cocktail Guesser (Easy).',
		1002,
		{ iconKey: 'star' }
	),
	scoreAchievement(
		'cocktail-guesser',
		'medium',
		500,
		'silver',
		'Mixologist Esperto',
		'Skilled Mixologist',
		'Raggiungi 500 pt in Cocktail Guesser (Media).',
		'Score 500 pts in Cocktail Guesser (Medium).',
		1003,
		{ iconKey: 'star' }
	),
	scoreAchievement(
		'cocktail-guesser',
		'medium',
		900,
		'gold',
		'Palato d’Oro',
		'Golden Palate',
		'Raggiungi 900 pt in Cocktail Guesser (Media).',
		'Score 900 pts in Cocktail Guesser (Medium).',
		1004,
		{ iconKey: 'trophy' }
	),
	scoreAchievement(
		'cocktail-guesser',
		'hard',
		600,
		'silver',
		'Alchimista del Bancone',
		'Bar Alchemist',
		'Raggiungi 600 pt in Cocktail Guesser (Alta).',
		'Score 600 pts in Cocktail Guesser (Hard).',
		1005,
		{ iconKey: 'star' }
	),
	scoreAchievement(
		'cocktail-guesser',
		'hard',
		1200,
		'gold',
		'Leggenda IBA',
		'IBA Legend',
		'Raggiungi 1.200 pt in Cocktail Guesser (Alta).',
		'Score 1,200 pts in Cocktail Guesser (Hard).',
		1006,
		{ iconKey: 'crown' }
	),

	// 2. Wordle
	scoreAchievement(
		'wordle',
		'daily',
		600,
		'bronze',
		'Parola del Giorno',
		'Word of the Day',
		'Raggiungi 600 pt nella Sfida del Giorno di Wordle.',
		'Score 600 pts in Daily Wordle.',
		1101,
		{ iconKey: 'puzzle' }
	),
	scoreAchievement(
		'wordle',
		'daily',
		800,
		'silver',
		'Intuito Lessicale',
		'Lexical Instinct',
		'Raggiungi 800 pt a Wordle Daily. Sblocca Camaleonte Enigmista.',
		'Score 800 pts in Daily Wordle. Unlocks Wordsmith Chameleon.',
		1102,
		{ iconKey: 'puzzle', rewardAvatarId: 'chameleon-wordsmith' }
	),
	scoreAchievement(
		'wordle',
		'daily',
		900,
		'gold',
		'Cecchino di Lettere',
		'Letter Sniper',
		'Raggiungi 900 pt nella Sfida del Giorno di Wordle.',
		'Score 900 pts in Daily Wordle.',
		1103,
		{ iconKey: 'crown' }
	),
	scoreAchievement(
		'wordle',
		'5',
		700,
		'bronze',
		'Classico Vincente',
		'Classic Winner',
		'Raggiungi 700 pt in Wordle 5 lettere.',
		'Score 700 pts in 5-letter Wordle.',
		1104,
		{ iconKey: 'puzzle' }
	),
	scoreAchievement(
		'wordle',
		'5',
		900,
		'silver',
		'Due Tentativi',
		'Two-Try Genius',
		'Raggiungi 900 pt in Wordle 5 lettere.',
		'Score 900 pts in 5-letter Wordle.',
		1105,
		{ iconKey: 'puzzle' }
	),
	scoreAchievement(
		'wordle',
		'quordle',
		1000,
		'silver',
		'Maestro Quordle',
		'Quordle Master',
		'Raggiungi 1.000 pt in Wordle Quordle (4×).',
		'Score 1,000 pts in Quordle (4×).',
		1106,
		{ iconKey: 'puzzle' }
	),
	scoreAchievement(
		'wordle',
		'octordle',
		2000,
		'gold',
		'Mente Octordle',
		'Octordle Mind',
		'Raggiungi 2.000 pt in Wordle Octordle (8×).',
		'Score 2,000 pts in Octordle (8×).',
		1107,
		{ iconKey: 'trophy' }
	),
	scoreAchievement(
		'wordle',
		'sedecordle',
		4000,
		'platinum',
		'Sovrano Sedecordle',
		'Sedecordle Sovereign',
		'Raggiungi 4.000 pt in Wordle Sedecordle (16×).',
		'Score 4,000 pts in Sedecordle (16×).',
		1108,
		{ iconKey: 'crown', isSecret: true }
	),

	// 3. Sudoku
	scoreAchievement(
		'sudoku',
		'easy',
		500,
		'bronze',
		'Prima Griglia',
		'First Grid',
		'Raggiungi 500 pt a Sudoku Facile.',
		'Score 500 pts in Easy Sudoku.',
		1201,
		{ iconKey: 'puzzle' }
	),
	scoreAchievement(
		'sudoku',
		'medium',
		1000,
		'bronze',
		'Righe & Colonne',
		'Rows & Columns',
		'Raggiungi 1.000 pt a Sudoku Medio.',
		'Score 1,000 pts in Medium Sudoku.',
		1202,
		{ iconKey: 'puzzle' }
	),
	scoreAchievement(
		'sudoku',
		'hard',
		1800,
		'silver',
		'Mente Numerica',
		'Numeric Mind',
		'Raggiungi 1.800 pt a Sudoku Difficile.',
		'Score 1,800 pts in Hard Sudoku.',
		1203,
		{ iconKey: 'puzzle' }
	),
	scoreAchievement(
		'sudoku',
		'expert',
		2500,
		'gold',
		'Gran Maestro Sudoku',
		'Sudoku Grandmaster',
		'Raggiungi 2.500 pt a Sudoku Avanzato.',
		'Score 2,500 pts in Expert Sudoku.',
		1204,
		{ iconKey: 'crown' }
	),

	// 4. Chess Mover
	scoreAchievement(
		'chess-mover',
		'easy',
		500,
		'bronze',
		'Scacco Rapido',
		'Quick Check',
		'Raggiungi 500 pt a Chess Mover (Facile).',
		'Score 500 pts in Chess Mover (Easy).',
		1301,
		{ iconKey: 'shield' }
	),
	scoreAchievement(
		'chess-mover',
		'medium',
		900,
		'silver',
		'Tattico di Scacchiera',
		'Board Tactician',
		'Raggiungi 900 pt a Chess Mover (Medio).',
		'Score 900 pts in Chess Mover (Medium).',
		1302,
		{ iconKey: 'shield' }
	),
	scoreAchievement(
		'chess-mover',
		'hard',
		1300,
		'gold',
		'Matto Inevitabile',
		'Inevitable Mate',
		'Raggiungi 1.300 pt a Chess Mover (Difficile).',
		'Score 1,300 pts in Chess Mover (Hard).',
		1303,
		{ iconKey: 'crown' }
	),

	// 5. Vita da Imperatore
	scoreAchievement(
		'vita-da-imperatore',
		'story',
		600,
		'bronze',
		'Primo Decreto',
		'First Decree',
		'Raggiungi 600 pt a Vita da Imperatore.',
		'Score 600 pts in Life of an Emperor.',
		1401,
		{ iconKey: 'crown' }
	),
	scoreAchievement(
		'vita-da-imperatore',
		'story',
		1400,
		'silver',
		'Regno Stabile',
		'Stable Reign',
		'Raggiungi 1.400 pt a Vita da Imperatore.',
		'Score 1,400 pts in Life of an Emperor.',
		1402,
		{ iconKey: 'crown' }
	),
	scoreAchievement(
		'vita-da-imperatore',
		'story',
		2200,
		'gold',
		'Imperatore Eterno',
		'Eternal Emperor',
		'Raggiungi 2.200 pt a Vita da Imperatore.',
		'Score 2,200 pts in Life of an Emperor.',
		1403,
		{ iconKey: 'crown' }
	),

	// 6. Naughty List Desk
	scoreAchievement(
		'naughty-list-desk',
		'standard',
		1000,
		'bronze',
		'Elfo Controllore',
		'Elf Inspector',
		'Raggiungi 1.000 pt in Naughty List Desk (Standard).',
		'Score 1,000 pts in Naughty List Desk (Standard).',
		1501,
		{ iconKey: 'medal' }
	),
	scoreAchievement(
		'naughty-list-desk',
		'standard',
		2500,
		'silver',
		'Timbro Perfetto',
		'Perfect Stamp',
		'Raggiungi 2.500 pt in Naughty List Desk (Standard).',
		'Score 2,500 pts in Naughty List Desk (Standard).',
		1502,
		{ iconKey: 'medal' }
	),
	scoreAchievement(
		'naughty-list-desk',
		'standard',
		4000,
		'gold',
		'Braccio Destro di Babbo',
		'Santa’s Right Hand',
		'Raggiungi 4.000 pt in Naughty List Desk (Standard).',
		'Score 4,000 pts in Naughty List Desk (Standard).',
		1503,
		{ iconKey: 'crown' }
	),
	scoreAchievement(
		'naughty-list-desk',
		'relaxed',
		2000,
		'silver',
		'Turno Sereno',
		'Chill Shift',
		'Raggiungi 2.000 pt in Naughty List Desk (Rilassato).',
		'Score 2,000 pts in Naughty List Desk (Relaxed).',
		1504,
		{ iconKey: 'medal' }
	),

	// 7. Tetromix
	scoreAchievement(
		'tetromix',
		'marathon',
		3000,
		'bronze',
		'Blocco su Blocco',
		'Block by Block',
		'Raggiungi 3.000 pt a Tetromix (Maratona).',
		'Score 3,000 pts in Tetromix (Marathon).',
		1601,
		{ iconKey: 'gamepad' }
	),
	scoreAchievement(
		'tetromix',
		'marathon',
		10000,
		'silver',
		'Re delle Linee',
		'Line King',
		'Raggiungi 10.000 pt a Tetromix. Sblocca Gorilla Arcade.',
		'Score 10,000 pts in Tetromix. Unlocks Arcade Gorilla.',
		1602,
		{ iconKey: 'gamepad', rewardAvatarId: 'gorilla-arcade' }
	),
	scoreAchievement(
		'tetromix',
		'marathon',
		25000,
		'gold',
		'Virtuoso Tetromix',
		'Tetromix Virtuoso',
		'Raggiungi 25.000 pt a Tetromix (Maratona).',
		'Score 25,000 pts in Tetromix (Marathon).',
		1603,
		{ iconKey: 'crown' }
	),

	// 8. Pac-Maze
	scoreAchievement(
		'pac-maze',
		'arcade',
		2000,
		'bronze',
		'Cacciatore di Puntini',
		'Pellet Chaser',
		'Raggiungi 2.000 pt a Pac-Maze.',
		'Score 2,000 pts in Pac-Maze.',
		1701,
		{ iconKey: 'gamepad' }
	),
	scoreAchievement(
		'pac-maze',
		'arcade',
		6000,
		'silver',
		'Incubo dei Fantasmi',
		'Ghost Nightmare',
		'Raggiungi 6.000 pt a Pac-Maze.',
		'Score 6,000 pts in Pac-Maze.',
		1702,
		{ iconKey: 'gamepad' }
	),
	scoreAchievement(
		'pac-maze',
		'arcade',
		15000,
		'gold',
		'Re del Labirinto',
		'Maze Monarch',
		'Raggiungi 15.000 pt a Pac-Maze.',
		'Score 15,000 pts in Pac-Maze.',
		1703,
		{ iconKey: 'crown' }
	),

	// 9. Dice of Destiny
	scoreAchievement(
		'dice-of-destiny',
		'standard',
		5000,
		'bronze',
		'Prima Scalata',
		'First Ascent',
		'Raggiungi 5.000 pt a Dice of Destiny.',
		'Score 5,000 pts in Dice of Destiny.',
		1801,
		{ iconKey: 'cards' }
	),
	scoreAchievement(
		'dice-of-destiny',
		'standard',
		25000,
		'silver',
		'Alchimista dei Dadi',
		'Dice Alchemist',
		'Raggiungi 25.000 pt a Dice of Destiny.',
		'Score 25,000 pts in Dice of Destiny.',
		1802,
		{ iconKey: 'cards' }
	),
	scoreAchievement(
		'dice-of-destiny',
		'standard',
		100000,
		'gold',
		'Sfida al Destino',
		'Defier of Fate',
		'Raggiungi 100.000 pt a Dice of Destiny.',
		'Score 100,000 pts in Dice of Destiny.',
		1803,
		{ iconKey: 'crown' }
	),

	// 10. Quartets
	scoreAchievement(
		'quartets',
		'daily',
		900,
		'bronze',
		'Prima Connessione',
		'First Connection',
		'Raggiungi 900 pt a Quartets (Daily).',
		'Score 900 pts in Daily Quartets.',
		1901,
		{ iconKey: 'puzzle' }
	),
	scoreAchievement(
		'quartets',
		'daily',
		1400,
		'silver',
		'Occhio Clinico',
		'Sharp Eye',
		'Raggiungi 1.400 pt a Quartets (Daily).',
		'Score 1,400 pts in Daily Quartets.',
		1902,
		{ iconKey: 'puzzle' }
	),
	scoreAchievement(
		'quartets',
		'daily',
		1700,
		'gold',
		'Quartetto Perfetto',
		'Perfect Quartet',
		'Raggiungi 1.700 pt a Quartets (Daily).',
		'Score 1,700 pts in Daily Quartets.',
		1903,
		{ iconKey: 'crown' }
	),
	scoreAchievement(
		'quartets',
		'unlimited',
		1400,
		'silver',
		'Catena Infinita',
		'Endless Chain',
		'Raggiungi 1.400 pt a Quartets (Illimitata).',
		'Score 1,400 pts in Unlimited Quartets.',
		1904,
		{ iconKey: 'puzzle' }
	),

	// 11. Scale
	scoreAchievement(
		'scale',
		'daily',
		250,
		'bronze',
		'Buon Senso della Scala',
		'Scale Sense',
		'Raggiungi 250 pt a Scale (Daily).',
		'Score 250 pts in Daily Scale.',
		2001,
		{ iconKey: 'chart' }
	),
	scoreAchievement(
		'scale',
		'daily',
		375,
		'silver',
		'Mira Calibrata',
		'Calibrated Aim',
		'Raggiungi 375 pt a Scale (Daily).',
		'Score 375 pts in Daily Scale.',
		2002,
		{ iconKey: 'chart' }
	),
	scoreAchievement(
		'scale',
		'daily',
		450,
		'gold',
		'Precisione Chirurgica',
		'Surgical Precision',
		'Raggiungi 450 pt su 500 a Scale (Daily).',
		'Score 450/500 pts in Daily Scale.',
		2003,
		{ iconKey: 'crown' }
	),
	scoreAchievement(
		'scale',
		'unlimited',
		400,
		'silver',
		'Spettro Sotto Controllo',
		'Spectrum Master',
		'Raggiungi 400 pt a Scale (Illimitata).',
		'Score 400 pts in Unlimited Scale.',
		2004,
		{ iconKey: 'chart' }
	),

	// 12. Survey
	scoreAchievement(
		'survey',
		'daily',
		600,
		'bronze',
		'Voce del Popolo',
		'Voice of the Crowd',
		'Raggiungi 600 pt a Survey (Daily).',
		'Score 600 pts in Daily Survey.',
		2101,
		{ iconKey: 'chart' }
	),
	scoreAchievement(
		'survey',
		'daily',
		1000,
		'silver',
		'Sondaggista Nato',
		'Born Pollster',
		'Raggiungi 1.000 pt a Survey (Daily).',
		'Score 1,000 pts in Daily Survey.',
		2102,
		{ iconKey: 'chart' }
	),
	scoreAchievement(
		'survey',
		'daily',
		1300,
		'gold',
		'Lettore di Menti',
		'Mind Reader',
		'Raggiungi 1.300 pt a Survey (Daily).',
		'Score 1,300 pts in Daily Survey.',
		2103,
		{ iconKey: 'crown' }
	),
	scoreAchievement(
		'survey',
		'unlimited',
		1000,
		'silver',
		'Pulse della Community',
		'Community Pulse',
		'Raggiungi 1.000 pt a Survey (Illimitata).',
		'Score 1,000 pts in Unlimited Survey.',
		2104,
		{ iconKey: 'chart' }
	),

	// 13. Trendline
	scoreAchievement(
		'trend-predictor',
		'daily',
		2500,
		'bronze',
		'Occhio sui Dati',
		'Data Eye',
		'Raggiungi 2.500 pt a Trendline (Daily).',
		'Score 2,500 pts in Daily Trendline.',
		2201,
		{ iconKey: 'chart' }
	),
	scoreAchievement(
		'trend-predictor',
		'daily',
		3750,
		'silver',
		'Analista Acuto',
		'Sharp Analyst',
		'Raggiungi 3.750 pt a Trendline (Daily).',
		'Score 3,750 pts in Daily Trendline.',
		2202,
		{ iconKey: 'chart' }
	),
	scoreAchievement(
		'trend-predictor',
		'daily',
		4400,
		'gold',
		'Oracolo dei Grafici',
		'Chart Oracle',
		'Raggiungi 4.400 pt su 5.000 a Trendline (Daily).',
		'Score 4,400/5,000 pts in Daily Trendline.',
		2203,
		{ iconKey: 'crown' }
	),

	// 14. Daily Quiz
	scoreAchievement(
		'daily-quiz',
		'daily',
		450,
		'bronze',
		'Mente Curiosa',
		'Curious Mind',
		'Raggiungi 450 pt al Daily Quiz.',
		'Score 450 pts in Daily Quiz.',
		2301,
		{ iconKey: 'star' }
	),
	scoreAchievement(
		'daily-quiz',
		'daily',
		650,
		'silver',
		'Enciclopedia Viva',
		'Living Encyclopedia',
		'Raggiungi 650 pt al Daily Quiz.',
		'Score 650 pts in Daily Quiz.',
		2302,
		{ iconKey: 'star' }
	),
	scoreAchievement(
		'daily-quiz',
		'daily',
		800,
		'gold',
		'Genio da Trivia',
		'Trivia Genius',
		'Raggiungi 800 pt al Daily Quiz.',
		'Score 800 pts in Daily Quiz.',
		2303,
		{ iconKey: 'crown' }
	),

	// --- Game Mastery ---
	{
		slug: 'mastery-wordle-modes-4',
		category: 'game_mastery',
		tier: 'silver',
		points: TIER_DEFAULT_POINTS.silver,
		gameId: 'wordle',
		mode: null,
		ruleType: 'game_modes_played_gte',
		threshold: 4,
		titleIt: 'Poliedrico Wordle',
		titleEn: 'Wordle All-Rounder',
		descriptionIt: 'Registra un punteggio in almeno 4 modalità diverse di Wordle.',
		descriptionEn: 'Record a score in at least 4 different Wordle modes.',
		iconKey: 'puzzle',
		rewardAvatarId: null,
		isSecret: false,
		sortOrder: 3001
	},
	{
		slug: 'mastery-sudoku-modes-4',
		category: 'game_mastery',
		tier: 'gold',
		points: TIER_DEFAULT_POINTS.gold,
		gameId: 'sudoku',
		mode: null,
		ruleType: 'game_modes_played_gte',
		threshold: 4,
		titleIt: 'Tuttofare Sudoku',
		titleEn: 'Sudoku Completionist',
		descriptionIt: 'Completa almeno una griglia in tutte e 4 le difficoltà Sudoku.',
		descriptionEn: 'Complete a grid in all 4 Sudoku difficulty levels.',
		iconKey: 'puzzle',
		rewardAvatarId: null,
		isSecret: false,
		sortOrder: 3002
	},
	{
		slug: 'mastery-cocktail-modes-3',
		category: 'game_mastery',
		tier: 'silver',
		points: TIER_DEFAULT_POINTS.silver,
		gameId: 'cocktail-guesser',
		mode: null,
		ruleType: 'game_modes_played_gte',
		threshold: 3,
		titleIt: 'Carta dei Cocktail Completa',
		titleEn: 'Full Cocktail Menu',
		descriptionIt: 'Gioca tutte e 3 le difficoltà di Cocktail Guesser.',
		descriptionEn: 'Record a score on all 3 Cocktail Guesser difficulties.',
		iconKey: 'star',
		rewardAvatarId: null,
		isSecret: false,
		sortOrder: 3003
	},
	{
		slug: 'mastery-attempts-wordle-daily-10',
		category: 'game_mastery',
		tier: 'silver',
		points: TIER_DEFAULT_POINTS.silver,
		gameId: 'wordle',
		mode: 'daily',
		ruleType: 'mode_attempts_gte',
		threshold: 10,
		titleIt: 'Abituè di Wordle',
		titleEn: 'Wordle Regular',
		descriptionIt: 'Vinci 10 Sfide del Giorno di Wordle.',
		descriptionEn: 'Record 10 Daily Wordle wins.',
		iconKey: 'medal',
		rewardAvatarId: null,
		isSecret: false,
		sortOrder: 3004
	},
	{
		slug: 'mastery-attempts-tetromix-10',
		category: 'game_mastery',
		tier: 'silver',
		points: TIER_DEFAULT_POINTS.silver,
		gameId: 'tetromix',
		mode: 'marathon',
		ruleType: 'mode_attempts_gte',
		threshold: 10,
		titleIt: 'Dipendente da Tetromix',
		titleEn: 'Tetromix Addict',
		descriptionIt: 'Completa 10 partite Maratona a Tetromix.',
		descriptionEn: 'Complete 10 Marathon runs in Tetromix.',
		iconKey: 'gamepad',
		rewardAvatarId: null,
		isSecret: false,
		sortOrder: 3005
	},

	// --- Special / Manual ---
	{
		slug: 'special-pioneer',
		category: 'special',
		tier: 'platinum',
		points: TIER_DEFAULT_POINTS.platinum,
		gameId: null,
		mode: null,
		ruleType: 'manual',
		threshold: 1,
		titleIt: 'Pioniere Eureka 2100!',
		titleEn: 'Eureka 2100! Pioneer',
		descriptionIt: 'Trofeo speciale assegnato dal team ai primi sostenitori della community.',
		descriptionEn: 'Special trophy granted by the team to early community supporters.',
		iconKey: 'spark',
		rewardAvatarId: null,
		isSecret: false,
		sortOrder: 4001
	}
] as const;
