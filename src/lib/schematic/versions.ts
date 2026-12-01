/**
 * Minecraft Java "DataVersion" -> release name.
 * Each entry is the data version of that release; a file is labelled with the
 * newest release whose data version is <= the file's.
 */
const DATA_VERSIONS: ReadonlyArray<readonly [number, string]> = [
  [1343, "1.12.2"],
  [1519, "1.13"],
  [1628, "1.13.1"],
  [1631, "1.13.2"],
  [1952, "1.14"],
  [1976, "1.14.4"],
  [2225, "1.15"],
  [2230, "1.15.2"],
  [2566, "1.16"],
  [2580, "1.16.2"],
  [2586, "1.16.5"],
  [2724, "1.17"],
  [2730, "1.17.1"],
  [2860, "1.18"],
  [2975, "1.18.2"],
  [3105, "1.19"],
  [3120, "1.19.2"],
  [3218, "1.19.3"],
  [3337, "1.19.4"],
  [3463, "1.20"],
  [3465, "1.20.1"],
  [3578, "1.20.2"],
  [3698, "1.20.3"],
  [3700, "1.20.4"],
  [3837, "1.20.5"],
  [3839, "1.20.6"],
  [3953, "1.21"],
  [3955, "1.21.1"],
  [4080, "1.21.2"],
  [4082, "1.21.3"],
  [4189, "1.21.4"],
  [4325, "1.21.5"],
  [4435, "1.21.6"],
  [4438, "1.21.7"],
  [4440, "1.21.8"],
  [4554, "1.21.9"],
  [4556, "1.21.10"],
];

export function mcVersionFromDataVersion(dataVersion: number | null | undefined) {
  if (!dataVersion || dataVersion < DATA_VERSIONS[0][0]) {
    return dataVersion ? "pre-1.12.2" : null;
  }
  let label: string | null = null;
  for (const [dv, name] of DATA_VERSIONS) {
    if (dv <= dataVersion) label = name;
    else break;
  }
  const newest = DATA_VERSIONS[DATA_VERSIONS.length - 1];
  return dataVersion > newest[0] ? `${newest[1]}+` : label;
}

/** Version choices for the upload form and browse filter (newest first). */
export const MC_VERSION_OPTIONS = Array.from(
  new Set(
    DATA_VERSIONS.map(([, name]) => name.split(".").slice(0, 2).join(".")),
  ),
).reverse();
