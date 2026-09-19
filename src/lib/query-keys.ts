export const qk = {
  me: ["me"] as const,
  users: {
    all: ["users"] as const,
    list: (filters: { q?: string; status?: string; role?: string }) =>
      ["users", "list", filters] as const,
    detail: (id: string) => ["users", "detail", id] as const,
  },
  roles: {
    all: ["roles"] as const,
    list: () => ["roles", "list"] as const,
    permissions: (roleId: string) => ["roles", "permissions", roleId] as const,
    catalog: ["permissions", "catalog"] as const,
  },
  settings: {
    site: ["settings", "site"] as const,
    modules: ["settings", "modules"] as const,
    trainingLoad: ["settings", "training-load"] as const,
    auth: ["settings", "auth"] as const,
    publicBranding: ["settings", "public-branding"] as const,
  },
  seasons: ["seasons"] as const,
  preferences: ["preferences", "me"] as const,
  avatar: (path: string | null) => ["avatar-url", path] as const,
  players: {
    all: ["players"] as const,
    list: (filters: { q?: string; status?: string; position?: string; seasonId?: string }) =>
      ["players", "list", filters] as const,
    detail: (id: string) => ["players", "detail", id] as const,
    photo: (path: string | null) => ["player-photo-url", path] as const,
  },
  availability: {
    all: ["availability"] as const,
    list: (playerId: string) => ["availability", "list", playerId] as const,
    current: (playerId: string) => ["availability", "current", playerId] as const,
  },
  injuries: {
    all: ["injuries"] as const,
    list: (filters: { q?: string; status?: string; severity?: string; playerId?: string }) =>
      ["injuries", "list", filters] as const,
    detail: (id: string) => ["injuries", "detail", id] as const,
    forPlayer: (playerId: string) => ["injuries", "for-player", playerId] as const,
    dashboard: (range?: { fromDate?: string; toDate?: string }) =>
      ["injuries", "dashboard", range ?? {}] as const,
  },
  attendance: {
    all: ["attendance"] as const,
    list: (filters: { q?: string; type?: string; fromDate?: string; toDate?: string }) =>
      ["attendance", "list", filters] as const,
    detail: (id: string) => ["attendance", "detail", id] as const,
    records: (sessionId: string) => ["attendance", "records", sessionId] as const,
    marking: (sessionId: string) => ["attendance", "marking", sessionId] as const,
    forPlayer: (playerId: string) => ["attendance", "for-player", playerId] as const,
    activeTimer: ["attendance", "active-timer"] as const,
    startable: ["attendance", "startable"] as const,
    timer: (id: string) => ["attendance", "timer", id] as const,
    dashboard: (range?: { fromDate?: string; toDate?: string }) =>
      ["attendance", "dashboard", range ?? {}] as const,
  },
  wellness: {
    all: ["wellness"] as const,
    questions: ["wellness", "questions"] as const,
    question: (id: string) => ["wellness", "question", id] as const,
    today: ["wellness", "today"] as const,
    myHistory: (limit?: number) => ["wellness", "my-history", limit ?? 60] as const,
    dashboard: (date?: string) => ["wellness", "dashboard", date ?? "today"] as const,
    forPlayer: (playerId: string) => ["wellness", "for-player", playerId] as const,
    window: ["wellness", "window"] as const,
    overrides: (date?: string) => ["wellness", "overrides", date ?? "today"] as const,
  },
  notifications: {
    all: ["notifications"] as const,
    mine: ["notifications", "mine"] as const,
    templates: (filters?: unknown) => ["notifications", "templates", filters ?? {}] as const,
    template: (id: string) => ["notifications", "template", id] as const,
    schedules: (filters?: unknown) => ["notifications", "schedules", filters ?? {}] as const,
    schedule: (id: string) => ["notifications", "schedule", id] as const,
    admin: () => ["notifications", "admin"] as const,
    preview: (scheduleId: string) => ["notifications", "preview", scheduleId] as const,
    dispatcher: () => ["notifications", "dispatcher"] as const,
  },
  announcements: {
    all: ["announcements"] as const,
    list: (filters?: unknown) => ["announcements", "list", filters ?? {}] as const,
    detail: (id: string) => ["announcements", "detail", id] as const,
  },
  analytics: {
    all: ["analytics"] as const,
    wellness: (playerId: string) => ["analytics", "wellness", playerId] as const,
    attendance: (playerId: string) => ["analytics", "attendance", playerId] as const,
    injury: (playerId: string) => ["analytics", "injury", playerId] as const,
    correlation: (playerId: string, windowDays?: number) =>
      ["analytics", "correlation", playerId, windowDays ?? 90] as const,
    load: (playerId: string) => ["analytics", "load", playerId] as const,
  },
  srpe: {
    all: ["srpe"] as const,
    myQueue: ["srpe", "my-queue"] as const,
    mine: (limit?: number) => ["srpe", "mine", limit ?? 60] as const,
    session: (sessionId: string) => ["srpe", "session", sessionId] as const,
    teamDashboard: (date?: string) => ["srpe", "team-dashboard", date ?? "today"] as const,
  },
  corrective: {
    all: ["corrective"] as const,
    exercises: (filters?: unknown) => ["corrective", "exercises", filters ?? {}] as const,
    exercise: (id: string) => ["corrective", "exercise", id] as const,
    programs: (filters?: unknown) => ["corrective", "programs", filters ?? {}] as const,
    program: (id: string) => ["corrective", "program", id] as const,
    assignments: (filters?: unknown) => ["corrective", "assignments", filters ?? {}] as const,
    assignment: (id: string) => ["corrective", "assignment", id] as const,
    myQueue: ["corrective", "my-queue"] as const,
    myHistory: (limit?: number) => ["corrective", "my-history", limit ?? 60] as const,
    playerAnalytics: (playerId: string) => ["corrective", "analytics", "player", playerId] as const,
    dashboard: (range?: { fromDate?: string; toDate?: string }) =>
      ["corrective", "dashboard", range ?? {}] as const,
    recommendations: (injuryId: string) => ["corrective", "recommendations", injuryId] as const,
    exerciseRecommendations: (injuryId: string, phase?: string) =>
      ["corrective", "exercise-recommendations", injuryId, phase ?? "any"] as const,
    rtpReadiness: (playerId: string) => ["corrective", "rtp-readiness", playerId] as const,
    duplicateCheck: (playerId: string, injuryId: string) =>
      ["corrective", "duplicate-check", playerId, injuryId] as const,
  },
  intelligence: {
    all: ["intelligence"] as const,
    player: (playerId: string) => ["intelligence", "player", playerId] as const,
    wellnessPlayer: (playerId: string) => ["intelligence", "wellness-player", playerId] as const,
    timeline: (playerId: string) => ["intelligence", "timeline", playerId] as const,
    availabilityDashboard: () => ["intelligence", "availability-dashboard"] as const,
    squad: () => ["intelligence", "squad"] as const,
  },
  sync: {
    all: ["sync"] as const,
    dashboard: () => ["sync", "dashboard"] as const,
    queue: (filters?: unknown) => ["sync", "queue", filters ?? {}] as const,
    queueItem: (id: string) => ["sync", "queue", id] as const,
    conflicts: (filters?: unknown) => ["sync", "conflicts", filters ?? {}] as const,
    conflict: (id: string) => ["sync", "conflict", id] as const,
  },
  audit: {
    all: ["audit"] as const,
    list: (filters?: unknown) => ["audit", "list", filters ?? {}] as const,
    detail: (id: string) => ["audit", "detail", id] as const,
    entityTypes: ["audit", "entity-types"] as const,
  },
  dashboard: {
    all: ["dashboard"] as const,
    overview: () => ["dashboard", "overview"] as const,
  },
  pwa: {
    all: ["pwa"] as const,
    status: () => ["pwa", "status"] as const,
  },
  pushSubscriptions: {
    all: ["push-subscriptions"] as const,
    list: () => ["push-subscriptions", "list"] as const,
    stats: () => ["push-subscriptions", "stats"] as const,
  },
  matches: {
    all: ["matches"] as const,
    list: (filters?: { status?: string; q?: string }) =>
      ["matches", "list", filters ?? {}] as const,
    detail: (id: string) => ["matches", "detail", id] as const,
    squad: (id: string) => ["matches", "squad", id] as const,
    events: (id: string) => ["matches", "events", id] as const,
    possessions: (id: string) => ["matches", "possessions", id] as const,
    participation: (id: string) => ["matches", "participation", id] as const,
    timeBreakdown: (id: string) => ["matches", "time-breakdown", id] as const,
    eventConfig: ["matches", "event-config"] as const,
    analysisSettings: ["matches", "analysis-settings"] as const,
    videoSources: (id: string) => ["matches", "video-sources", id] as const,
  },
  competitions: {
    all: ["competitions"] as const,
    list: (seasonId?: string, includeArchived?: boolean) =>
      ["competitions", "list", seasonId ?? null, Boolean(includeArchived)] as const,
  },

  push: {
    all: ["push"] as const,
    config: () => ["push", "config"] as const,
    status: () => ["push", "status"] as const,
    test: () => ["push", "test"] as const,
  },
  presence: {
    all: ["presence"] as const,
    board: (date: string) => ["presence", "board", date] as const,
  },
  notificationCoverage: {
    all: ["notification-coverage"] as const,
    board: () => ["notification-coverage", "board"] as const,
  },
  telestration: {
    all: ["telestration"] as const,
    annotations: (matchId: string, eventId?: string | null) =>
      ["telestration", "annotations", matchId, eventId ?? null] as const,
    decks: () => ["telestration", "decks"] as const,
    deck: (id: string) => ["telestration", "deck", id] as const,
  },

};

