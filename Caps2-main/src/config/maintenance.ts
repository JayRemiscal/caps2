/**
 * ===============================================================================
 *                    SYSTEM MAINTENANCE MODE CONFIGURATION
 * ===============================================================================
 * 
 * INSTRUCTIONS:
 * 1. Change `MAINTENANCE_ENABLED` to `true` when you want to turn ON maintenance
 *    mode for Vercel deployments.
 * 2. Push / upload your code to Vercel (e.g. `git push`).
 * 3. Change `MAINTENANCE_ENABLED` back to `false` when maintenance is finished.
 * 
 * SAFEGUARD FOR LOCAL DEVELOPMENT:
 * Maintenance mode will ONLY activate when running on Vercel (or production domains).
 * When running locally (`localhost`, `127.0.0.1`, `npm run dev`), normal access
 * is preserved so you are never locked out of development.
 * 
 * If you want to preview the maintenance screen on localhost, set:
 * `PREVIEW_LOCALLY = true`
 */

/** Set to `true` to activate maintenance mode when deployed to Vercel */
export const MAINTENANCE_ENABLED = false;

/** Set to `true` if you want to preview the maintenance screen on localhost */
export const PREVIEW_LOCALLY = false;

/** Customizable details displayed on the maintenance screen */
export const MAINTENANCE_DETAILS = {
  title: "Under Scheduled Maintenance",
  subtitle: "Mindanao Mission Academy · Central Student Association Portal",
  message: "We are currently performing essential system updates and optimizations to ensure the highest reliability and security for our election system.",
  estimatedTime: "We expect to be back online shortly. Thank you for your patience!",
  contactEmail: "jay.remiscal@msunaawan.edu.ph",
};

/**
 * Staff bypass passcodes to unlock the portal during maintenance.
 * You can add, remove, or change any of these passcodes.
 */
export const BYPASS_PASSCODES: string[] = [
  'pogi'

];


/**
 * Checks if the application is running in a Vercel environment or production remote host.
 */
export const isRunningOnVercel = (): boolean => {
  // 1. Build-time Vercel flag injected by Vite config
  if (typeof (window as any)?.__IS_VERCEL__ !== 'undefined' && (window as any).__IS_VERCEL__) {
    return true;
  }

  // 2. Vite environment variables
  if (import.meta.env.VITE_VERCEL_ENV || import.meta.env.VERCEL) {
    return true;
  }

  // 3. Runtime hostname inspection
  if (typeof window !== 'undefined' && window.location) {
    const host = window.location.hostname.toLowerCase();

    // Direct vercel.app domains
    if (host.includes('vercel.app')) {
      return true;
    }

    // Check if NOT running on local development host
    const isLocal =
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '::1' ||
      host.endsWith('.local') ||
      /^192\.168\./.test(host) ||
      /^10\./.test(host) ||
      /^172\.(1[6-9]|2[0-9]|3[0-1])\./.test(host);

    if (!isLocal) {
      // Deployed remotely on custom production domain
      return true;
    }
  }

  return false;
};

/**
 * Determines whether the maintenance page should be rendered.
 */
export const isMaintenanceActive = (): boolean => {
  if (!MAINTENANCE_ENABLED) return false;
  if (PREVIEW_LOCALLY) return true;
  return isRunningOnVercel();
};
