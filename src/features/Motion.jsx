import React from 'react';

// Paired side/front views. Coordinates represent head, shoulder, hip, knee,
// ankle, elbow and wrist. Shared families illustrate the main joint action.
const standing = [
  [50, 15],
  [50, 29],
  [50, 62],
  [51, 89],
  [51, 114],
];
const seated = [
  [35, 17],
  [35, 31],
  [35, 65],
  [64, 65],
  [64, 94],
];
const lying = [
  [15, 58],
  [29, 58],
  [60, 58],
  [83, 58],
  [83, 84],
];
const hinge = [
  [82, 36],
  [70, 43],
  [37, 64],
  [48, 89],
  [48, 114],
];
const wide = [...standing.slice(0, 3), [70, 84], [88, 104]];
const stride = [
  [57, 15],
  [54, 29],
  [48, 62],
  [69, 83],
  [62, 111],
];
const trailing = [...stride.slice(0, 3), [35, 87], [12, 96]];
const run = [stride, [43, 46, 25, 36], [67, 45, 84, 31], trailing];
const poses = {
  running: run,
  treadmill: run,
  jumpRope: [standing, [39, 47, 32, 64], [39, 40, 32, 57], standing.map(([x, y]) => [x, y - 7])],
  bike: [
    [
      [66, 16],
      [56, 28],
      [31, 53],
      [56, 72],
      [51, 100],
    ],
    [66, 46, 84, 51],
    [66, 46, 84, 51],
    [
      [66, 16],
      [56, 28],
      [31, 53],
      [62, 47],
      [51, 74],
    ],
  ],
  elliptical: [stride, [66, 44, 76, 27], [39, 45, 48, 27], trailing],
  stairs: [stride, [43, 46, 25, 36], [62, 46, 80, 36], [...stride.slice(0, 3), [77, 65], [78, 93]]],
  rower: [
    [
      [56, 27],
      [49, 39],
      [32, 69],
      [56, 49],
      [80, 72],
    ],
    [69, 45, 89, 51],
    [5, 55, 24, 55],
    [
      [10, 27],
      [14, 40],
      [26, 70],
      [53, 70],
      [80, 72],
    ],
  ],
  pullUp: [
    [
      [50, 40],
      [50, 54],
      [50, 84],
      [52, 105],
      [30, 114],
    ],
    [53, 33, 54, 12],
    [65, 44, 54, 12],
    standing,
  ],
  straightArmPulldown: [standing, [67, 17, 86, 8], [56, 49, 57, 70]],
  hipAbduction: [standing, [39, 46, 41, 66], [39, 46, 41, 66], wide],
  hipAdduction: [wide, [39, 46, 41, 66], [39, 46, 41, 66], standing],
  calfRaise: [standing, [55, 49, 59, 69], [55, 42, 59, 62], standing.map(([x, y]) => [x, y - 7])],
  shrug: [standing, [54, 49, 55, 69], [54, 43, 55, 63], [standing[0], [50, 23], ...standing.slice(2)]],
  dip: [
    standing,
    [50, 49, 50, 69],
    [30, 60, 50, 69],
    [
      [60, 36],
      [55, 49],
      [50, 81],
      [50, 106],
      [29, 115],
    ],
  ],
  reverseCrunch: [
    [
      [14, 84],
      [28, 84],
      [58, 84],
      [58, 57],
      [86, 57],
    ],
    [47, 89, 67, 89],
    [47, 89, 67, 89],
    [
      [14, 84],
      [28, 84],
      [54, 69],
      [42, 44],
      [68, 33],
    ],
  ],
  russianTwist: [
    [
      [26, 47],
      [34, 59],
      [48, 89],
      [75, 75],
      [96, 90],
    ],
    [52, 68, 70, 60],
    [24, 76, 7, 65],
  ],
  abWheel: [
    [
      [62, 43],
      [52, 54],
      [27, 73],
      [30, 100],
      [5, 100],
    ],
    [65, 76, 76, 99],
    [85, 87, 97, 99],
    [
      [86, 70],
      [72, 75],
      [52, 86],
      [30, 100],
      [5, 100],
    ],
  ],

  benchPress: [lying, [32, 78, 46, 58], [29, 37, 30, 15]],
  chestFly: [lying, [40, 74, 56, 78], [32, 37, 31, 15]],
  pullover: [lying, [13, 46, 2, 33], [29, 37, 30, 15]],
  shoulderPress: [seated, [51, 50, 59, 30], [36, 17, 37, 2]],
  verticalPull: [seated, [43, 15, 53, 1], [28, 50, 49, 34]],
  row: [seated, [55, 36, 74, 39], [22, 48, 41, 49]],
  bicepsCurl: [standing, [51, 50, 54, 70], [51, 50, 61, 33]],
  tricepsPushdown: [standing, [51, 50, 71, 49], [51, 50, 52, 70]],
  tricepsExtension: [standing, [55, 10, 36, 21], [55, 10, 67, 1]],
  tricepsKickback: [hinge, [50, 52, 56, 71], [50, 52, 31, 59]],
  lateralRaise: [standing, [42, 48, 41, 68], [29, 29, 9, 30]],
  frontRaise: [standing, [55, 49, 59, 69], [70, 30, 91, 31]],
  rearDelt: [hinge, [70, 64, 70, 84], [56, 29, 39, 17]],
  facePull: [standing, [70, 29, 90, 29], [37, 36, 57, 23]],
  kneeExtension: [seated, [35, 50, 40, 64], [35, 50, 40, 64], [...seated.slice(0, 4), [93, 64]]],
  legCurl: [seated, [35, 50, 40, 64], [35, 50, 40, 64], [...seated.slice(0, 4), [41, 87]]],
  squat: [
    standing,
    [69, 33, 88, 34],
    [70, 46, 89, 47],
    [
      [63, 34],
      [57, 47],
      [33, 78],
      [65, 85],
      [51, 114],
    ],
  ],
  splitSquat: [
    [
      [50, 15],
      [50, 29],
      [50, 62],
      [65, 86],
      [76, 114],
    ],
    [50, 49, 49, 69],
    [50, 72, 49, 92],
    [
      [50, 37],
      [50, 51],
      [50, 84],
      [78, 84],
      [76, 114],
    ],
  ],
  hipHinge: [standing, [52, 49, 54, 69], [69, 64, 69, 84], hinge],
  deadlift: [hinge, [69, 64, 69, 84], [52, 49, 54, 69], standing],
  legPress: [
    [
      [15, 52],
      [23, 65],
      [45, 88],
      [45, 54],
      [72, 71],
    ],
    [23, 84, 42, 88],
    [23, 84, 42, 88],
    [
      [15, 52],
      [23, 65],
      [45, 88],
      [68, 66],
      [91, 44],
    ],
  ],
  hipThrust: [
    [
      [12, 74],
      [25, 74],
      [55, 95],
      [79, 75],
      [80, 104],
    ],
    [39, 88, 56, 95],
    [42, 70, 57, 74],
    [
      [12, 74],
      [25, 74],
      [55, 74],
      [80, 75],
      [80, 104],
    ],
  ],
  plank: [
    [
      [86, 62],
      [73, 67],
      [47, 77],
      [24, 86],
      [4, 94],
    ],
    [71, 93, 91, 93],
    [71, 93, 91, 93],
  ],
  pushUp: [
    [
      [87, 42],
      [75, 48],
      [48, 63],
      [25, 77],
      [4, 89],
    ],
    [75, 69, 75, 89],
    [58, 86, 75, 89],
    [
      [86, 73],
      [73, 75],
      [47, 80],
      [24, 84],
      [4, 89],
    ],
  ],
  legRaise: [standing, [50, 10, 50, 1], [50, 10, 50, 1], [...standing.slice(0, 3), [77, 62], [91, 84]]],
  crunch: [
    lying,
    [36, 40, 50, 50],
    [46, 35, 55, 49],
    [
      [27, 37],
      [37, 46],
      [60, 58],
      [83, 58],
      [83, 84],
    ],
  ],
};
export default function Motion({ family }) {
  const pose = poses[family];
  if (!pose) return null;
  const [start, from, to, end = start] = pose;
  return (
    <figure className="mb-3 rounded-2xl bg-input p-2">
      <svg
        viewBox="0 0 216 128"
        className="mx-auto h-40 max-w-full"
        aria-label="Esquema do movimento em duas posições"
      >
        {[start, end].map((body, i) => {
          const [x, y] = body[0],
            arm = i ? to : from;
          return (
            <g
              key={i}
              transform={`translate(${i * 116} 5)`}
              fill="none"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="6"
            >
              <circle cx={x} cy={y} r="8" fill="currentColor" />
              <polyline points={body.join(' ')} stroke="currentColor" />
              <polyline points={[body[1], arm].join(' ')} stroke="rgb(var(--primary))" />
              <circle cx={arm[2]} cy={arm[3]} r="4" fill="rgb(var(--primary))" />
            </g>
          );
        })}
      </svg>
      <figcaption className="text-center text-xs text-muted">
        Esquema da família do exercício · equipamento omitido
      </figcaption>
    </figure>
  );
}
