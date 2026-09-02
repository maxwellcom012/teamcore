// Team Core xG — public API.
//
// "Team Core baseline location-based xG model": a transparent in-house model
// built on distance and visible goal angle, with documented adjustments that
// apply only when the corresponding attribute is actually tagged. It is NOT an
// externally trained model. xG never replaces goals or shots; it is an
// additional analytical metric.

export * from "./config";
export * from "./model";
export * from "./aggregate";
