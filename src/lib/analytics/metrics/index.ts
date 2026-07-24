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

// --- Phase 6D.4 territory & field control ---
import "./field-tilt";
import "./opponent-half-possession-pct";
import "./defensive-third-possession-pct";
import "./middle-third-possession-pct";
import "./final-third-possession-pct";
import "./territory-gain";
import "./average-distance-to-goal";
import "./average-starting-height";
import "./average-ending-height";

// --- Phase 6D.4 ball progression ---
import "./vertical-progression-rate";
import "./forward-progression-pct";
import "./progressive-possession-pct";
import "./average-progression-per-possession";
import "./directness-index";
import "./ball-advancement-rate";

// --- Phase 6D.4 chance creation ---
import "./shot-creating-actions";
import "./goal-creating-actions";
import "./key-pass-chains";
import "./final-third-sequences";
import "./penalty-area-sequences";
import "./dangerous-possessions";

// --- Phase 6D.4 build-up intelligence ---
import "./average-build-up-speed";
import "./build-up-directness";
import "./build-up-vertical-gain";
import "./build-up-efficiency";
import "./possessions-ending-with-shot";
import "./possessions-ending-in-final-third";
import "./possessions-ending-in-penalty-area";

// --- Phase 6D.4 possession intelligence ---
import "./average-events-per-possession";
import "./average-forward-events";
import "./average-backward-events";
import "./average-lateral-events";
import "./forward-ratio";
import "./vertical-ratio";

// --- Phase 6D.4 tactical shape (heuristic) ---
import "./average-defensive-line-height";
import "./average-team-height";
import "./average-attacking-height";
import "./team-width-estimate";
import "./compactness-estimate";

// --- Phase 6D.5 possession style ---
import "./possession-pct";
import "./team-average-possession-duration";
import "./long-possession-pct";
import "./short-possession-pct";
import "./average-passes-per-possession";
import "./possession-retention-rate";

// --- Phase 6D.5 build-up style ---
import "./short-build-up-pct";
import "./direct-build-up-pct";
import "./mixed-build-up-pct";
import "./average-goalkeeper-involvement";
import "./defensive-third-exit-rate";
import "./central-build-up-pct";
import "./wide-build-up-pct";

// --- Phase 6D.5 progression style ---
import "./progressive-pass-ratio";
import "./progressive-carry-ratio";
import "./ball-progression-balance";
import "./verticality-index";
import "./directness-rating";

// --- Phase 6D.5 attacking style ---
import "./wing-attacks-pct";
import "./central-attacks-pct";
import "./left-side-usage";
import "./right-side-usage";
import "./half-space-usage";
import "./crossing-frequency";
import "./through-ball-frequency";
import "./cut-back-frequency";

// --- Phase 6D.5 defensive style ---
import "./high-press-pct";
import "./mid-block-pct";
import "./low-block-pct";
import "./counter-press-pct";
import "./pressing-intensity-index";
import "./defensive-aggression";
import "./defensive-compactness-index";

// --- Phase 6D.5 transition style ---
import "./fast-transition-pct";
import "./slow-transition-pct";
import "./counter-attack-frequency";
import "./average-transition-duration";
import "./transition-directness";

// --- Phase 6D.5 chance profile ---
import "./cross-created-chances";
import "./through-ball-chances";
import "./combination-chances";
import "./counter-attack-chances";
import "./set-piece-chances";
