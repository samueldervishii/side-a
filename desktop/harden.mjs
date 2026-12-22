// Turns off the ways another program could run its own code through Side A's copy of Electron.
import { flipFuses, FuseVersion, FuseV1Options as F } from "@electron/fuses";
await flipFuses(process.argv[2], { version: FuseVersion.V1, [F.RunAsNode]: false, [F.EnableNodeOptionsEnvironmentVariable]: false, [F.EnableNodeCliInspectArguments]: false, [F.GrantFileProtocolExtraPrivileges]: false });
