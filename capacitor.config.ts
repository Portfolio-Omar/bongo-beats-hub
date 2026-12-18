import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.bongobeats.oldskool",
  appName: "Bongo Old Skool",
  webDir: "dist",
  bundledWebRuntime: false,
  server: {
    // Load the live Netlify site so published web changes appear in the installed app.
    url: "https://oldskoool.netlify.app",
    androidScheme: "https",
    cleartext: false,
  },
};

export default config;
