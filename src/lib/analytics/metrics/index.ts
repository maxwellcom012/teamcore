// Side-effect imports — each metric self-registers into the registry on
// import. Adding a new metric only requires a new file plus an entry here.

// --- Phase 6D.1 foundation metrics ---
import "./progressive-passes";
import "./forward-passes";
import "./backward-passes";
import "./lateral-passes";
import "./successful-passes";
import "./unsuccessful-passes";
import "./long-balls";
import "./through-balls";
import "./crosses";
import "./final-third-entries";
import "./penalty-area-entries";
import "./progressive-carries";

// --- Phase 6D.2 advanced passing metrics ---
import "./total-passes";
import "./pass-accuracy";
import "./key-passes";
import "./assists";
import "./pre-assists";
import "./passes-into-final-third";
import "./passes-into-penalty-area";
import "./switches-of-play";
import "./line-breaking-passes";
import "./progressive-pass-distance";
import "./average-pass-length";
import "./average-forward-pass-distance";
import "./average-backward-pass-distance";

// --- Phase 6D.2 build-up metrics ---
import "./build-up-possessions";
import "./successful-build-ups";
import "./build-up-success-rate";
import "./average-build-up-length";
import "./average-build-up-passes";
import "./build-up-to-final-third";
import "./build-up-to-penalty-area";
import "./direct-build-ups";
import "./patient-build-ups";
import "./build-up-failures";

// --- Phase 6D.3 defensive metrics ---
import "./total-defensive-actions";
import "./tackles";
import "./successful-tackles";
import "./tackle-success-rate";
import "./interceptions";
import "./recoveries";
import "./recoveries-opponent-half";
import "./clearances";
import "./blocks";
import "./defensive-duels";
import "./defensive-duel-success-rate";
import "./pressures";
import "./counter-presses";
import "./pressing-regains";
import "./forced-turnovers";

// --- Phase 6D.3 possession metrics ---
import "./total-possessions";
import "./average-possession-duration";
import "./average-possession-events";
import "./longest-possession";
import "./shortest-possession";
import "./possessions-reaching-final-third";
import "./possessions-reaching-penalty-area";
import "./possession-success-rate";
import "./own-half-possessions";
import "./opponent-half-possessions";

// --- Phase 6D.3 transition metrics ---
import "./attacking-transitions";
import "./defensive-transitions";
import "./counter-attacks";
import "./fast-attacks";
import "./transition-duration";
import "./transition-passes";
import "./transition-entries-final-third";
import "./transition-entries-penalty-area";

// --- Phase 6D.3 progression metrics ---
import "./progressive-actions";
import "./progressive-action-distance";
import "./carries-into-final-third";
import "./carries-into-penalty-area";
import "./forward-carries";
import "./backward-carries";
import "./lateral-carries";
