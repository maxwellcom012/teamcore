// Pitch layer — draws the reusable 0-100 pitch. Trivial wrapper so maps
// can compose the pitch inline just like any other layer.
import { MapPitch } from "../map-pitch";
export function PitchLayer(props: { opacity?: number }) {
  return <MapPitch {...props} />;
}
