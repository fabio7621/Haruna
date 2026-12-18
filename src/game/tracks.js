// Original downhill routes. Each bend is [start in metres, span in metres,
// signed angle in degrees]. Positive turns are right-handers.
export const haruna = {
  id: "haruna",
  name: "榛名山",
  english: "HARUNA",
  length: 5200,
  ends: [1300, 2600, 3900, 5200],
  startTime: 76,
  bonus: 65,
  preview: [199, 174],
  grade: s => 0.061 + 0.025 * Math.sin(s * 0.009) + 0.014 * Math.sin(s * 0.021),
  turns: [
    [145, 130, 42],
    [335, 145, -68],
    [546, 110, 52],
    [708, 102, -96],
    [895, 130, 105],
    [1110, 115, -44],
    [1370, 110, 56],
    [1545, 138, -137],
    [1770, 122, 114],
    [1975, 96, -60],
    [2140, 142, 90],
    [2360, 128, -119],
    [2680, 125, 148],
    [2900, 124, -154],
    [3120, 128, 160],
    [3350, 125, -156],
    [3570, 132, 145],
    [3770, 95, -66],
    [3970, 142, -95],
    [4180, 115, 68],
    [4380, 134, -112],
    [4605, 112, 65],
    [4780, 108, -49],
    [4950, 114, 38],
  ],
};

export const iroha = {
  id: "iroha",
  name: "伊呂波坂",
  english: "IROHAZAKA",
  length: 6400,
  ends: [1600, 3200, 4800, 6400],
  startTime: 96,
  bonus: 84,
  preview: [1900, 1325],
  grade(s) {
    // A 440 m descent, steepest in the heart of the switchbacks.
    const phase = (2 * Math.PI * s) / this.length;
    return 440 / this.length - 0.017 * Math.cos(phase) +
      0.013 * Math.sin(4 * phase) + 0.008 * Math.sin(9 * phase);
  },
  turns: [
    // Upper forest. Two linked hairpins lead into the first long crossing.
    [154, 134, 56],
    [384, 110, -103],
    [592, 124, 145],
    [774, 120, -155],
    [978, 120, 130],
    [1222, 118, -108],

    // The first staircase alternates longer exits and tight reversals.
    [1660, 122, 155],
    [1852, 132, -172],
    [2026, 134, 175],
    [2219, 120, -151],
    [2412, 122, 157],
    [2624, 132, -174],
    [2824, 110, 134],
    [3016, 108, -93],

    // The gorge. Nine turns with little room between braking points.
    [3258, 108, -128],
    [3424, 130, 169],
    [3590, 132, -172],
    [3770, 126, 162],
    [3936, 134, -176],
    [4104, 126, 163],
    [4272, 122, -155],
    [4444, 130, 170],
    [4628, 112, -118],

    // Lower valley. Carry speed over the bridges and into the final S.
    [5116, 137, 108],
    [5390, 118, -52],
    [5616, 122, 101],
    [5948, 130, -104],
    [6148, 110, 58],
  ],
};
