// The config that the shared code is tested with (the apps each have their own: see src/js/config/ in an app).
// The instrument is the sackpipa's (see sackpipaConfig.js), because the player tests run against the
// sackpipa instrument. Debug logging is silenced.
import { _base, player, hps } from "./appConfig";
import sackpipaConfig from "./sackpipaConfig";

export default {
  ..._base,
  shouldDebug: false,
  debugDisabledModules: ["state"],
  prodDomain: "localhost",
  isMobileBuild: false,
  errorReloadDisabled: false,
  environment: "dev",
  player,
  hps,
  instrument: sackpipaConfig,
};
