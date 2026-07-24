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
