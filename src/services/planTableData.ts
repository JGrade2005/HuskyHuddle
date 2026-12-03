// Placeholder study tables. The public floor maps show no furniture, so these were generated once
// and are now fixed, because saved groups refer to table numbers. Never renumber or reuse a number:
// to remove a table delete its line, and give new tables the next unused number.
// Each line is: number x y (a table's middle) or: number x1 y1 x2 y2 (a small room or booth that
// counts as one table). Coordinates are percentages of the plan.
// src/services/floorPlans.ts parses these strings.

export const PLAN_TABLES: Record<string, Record<string, string>> = {
  'Homer Babbidge Library': {
    '4': `
1 46.9 48.6 52.2 54.9
2 0.3 64.1 8.2 79.4
3 0.3 95.6 6.2 99.4
4 92.3 15.2 99.7 28.1
5 93.8 0.6 99.7 4.4
6 75 75.2 80.7 83.4
7 93.8 95.6 99.7 99.4
`,
    '3': `
1 40 18.6 59.7 29.4
2 8.2 38.6 14.9 47.1
3 21.3 40.2 26.4 46.8
4 8.2 59.3 14.9 67.9
5 21.3 61.3 26.4 67.7
6 94.8 15.1 99.7 27.4
7 75 75.3 80.7 83.4
`,
    '2': `
1 89.9 33
2 96.7 33
3 89.9 41.1
4 96.7 41.1
5 89.9 57.3
6 96.7 57.3
7 89.9 65.4
8 96.7 65.4
9 0.3 0.6 5.7 4.4
10 94.3 0.6 99.7 4.4
11 94.3 95.6 99.7 99.4
12 81 42.6 86 49
13 73.6 74.3 80.7 81.8
14 91.2 70 95.7 81.8
`,
    '1': `
1 12.3 2.8
2 24.2 2.8
3 43.3 2.8
4 56.3 2.8
5 43.3 12.8
6 50 12.8
7 56.7 12.8
8 43.3 24.3
9 50 24.3
10 56.7 24.3
11 12.8 34
12 24.9 34
13 12.4 64.8
14 24.9 64.8
15 2.3 63.2
16 2.3 83.8
17 11.2 97.3
18 23.2 97.3
19 19.3 15.1 26.7 22.4
20 19.3 41.1 24.1 46.9
21 19.3 51.6 24.1 57.4
22 27.7 60.6 31.7 68.4
23 69.3 43.1 74.7 49.1
`,
    // Tables P-1 to P-10 were in Bookworms Cafe, which became open seating on 2026-12-03. Groups
    // can meet anywhere there, so it has no tables. The numbers stay unused.
    P: `
11 78.8 39.8
12 78.8 30.6
13 54.4 97.4
14 54.4 88.2
15 14.7 2.1 19.9 8.4
16 59.6 15 68.7 27.4
17 59.6 54.6 68.7 60.4
`,
    B: `
1 20.6 21.6 27.4 30.9
2 53.6 50.6 57.5 55.9
3 53.6 58.6 57.5 63.8
4 12.9 50.6 19.7 59.9
5 21.1 75 27.7 84.1
6 49.6 65 62.7 76.6
`,
    A: `
`,
  },
  'Student Union': {
    // Table 4-1 was in the small meeting room inside Room 32, shut in by Room 32 and the open area
    // below it. Removed on 2026-12-03, so 4-1 stays unused.
    '4': `
2 48.2 49.2 52.4 57
`,
    // Tables 3-1 to 3-12 were in the floor 3 meeting rooms (SU 3xx), which are booked through the
    // Student Union, so they became bookable on 2026-12-03 and groups cannot be placed there. The
    // numbers stay unused.
    '3': `
`,
    '2': `
1 42.4 53.1 47 62
`,
    '1': `
1 35.5 54.4
2 50.3 54.4
3 39.4 24.9 41.5 38.1
4 56.7 48.3 62.4 61.5
5 63 48.3 69.1 61.5
`,
  },
}
