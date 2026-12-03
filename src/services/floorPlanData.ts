// Floor plan shapes ported from the design canvas (resources/ui-demo/source/Library.dc.html).
// Each area line is: kind x1 y1 x2 y2 label. Later lines draw on top of earlier ones.
// Kind `open` is open seating, such as a food court or cafe, where groups can meet anywhere.
// Kind `bookable` is a meeting room that has to be booked ahead, so groups cannot be placed there.
// Homer Babbidge Library coordinates are percentages of the plan. Student Union coordinates
// are pixels on its 1650 x 556 public floor map. Both are simplified and approximate.
// src/services/floorPlans.ts parses these strings.

export interface LevelSource {
  code: string
  name: string
  floors: string
  areas: string
}

export const LIBRARY_LEVELS: LevelSource[] = [
  {
    code: '4',
    name: 'Quiet study floor',
    floors: '0 0 100 100',
    areas: `
staff 2 0 39.6 30 Humanities Institute
room 39.8 16.4 59.6 30 Conference Room 4209
core 39.8 30.5 59.6 38 Restrooms
core 39.8 38 59.6 45 Stairs · Elevators
booth 46.6 48 52.5 55.5 Booth
staff 40 58 60 100 Heritage Room 4118
stacks 10 35.3 34.3 47 B
stacks 10 54.7 34.3 66 B
core 12.3 73 19 82.4 Stairs
stacks 10.3 87.8 16.7 96.6
stacks 25 87.8 31.4 96.6 B
core 0 45.5 5.5 54.5 Stairs
group 0 63.5 8.5 80 4-134 A·B
group 0 95 6.5 100 4-129
stacks 62 3.5 79 25 P · PR
core 81.3 16 88 25 Stairs
group 92 14.6 100 28.7 4-182 A·B
group 93.5 0 100 5 4-177
stacks 62.4 29 84.7 49.4 PT
stacks 62.4 53 84.7 70.5 PZ
stacks 63 74.6 74 96 PR
group 74.7 74.6 81 84 4-200
core 81.3 74.6 88 84 Stairs
stacks 88.4 74 97 85.5 G-P
stacks 82 85.5 97 94.5 Oversize B-F
group 93.5 95 100 100 4-100
`,
  },
  {
    code: '3',
    name: 'Q Center, map collection',
    floors: '0 0 100 100',
    areas: `
room 0 0 38.6 25 Q Center
core 11.3 16 18 25 Stairs
stacks 38.6 3.5 61 15.7
study 39.7 18 60 30 Graduate Study Commons
core 39.7 30 60 37.6 Restrooms
core 39.7 37.6 60 44.5 Stairs · Elevators
room 40 57 60 98 Map Collection
booth 7.9 38 15.2 47.7 Group booth
booth 21 39.6 26.7 47.4 Booth
booth 7.9 58.7 15.2 68.5 Group booth
booth 21 60.7 26.7 68.3 Booth
core 0 47 5 56 Stairs
core 14.5 74.7 21.3 84 Stairs
stacks 65 3.5 92 15 D
core 82 16.5 88.7 25.3 Stairs
group 94.5 14.5 100 28 3-166 A·B
stacks 65 28.7 94 44.7 D · E
stacks 65 52.3 94 69.6 F · K
stacks 65 74.7 73.6 84 L
group 74.7 74.7 81 84 3-182
core 81.4 74.7 88.5 84 Stairs
stacks 89 74.7 96.8 84 L
`,
  },
  {
    code: '2',
    name: 'Writing Center, classrooms',
    floors: '0 0 100 100',
    areas: `
group 0 0 6 5 2-149
group 94 0 100 5 2-177
group 94 95 100 100 2-100
stacks 6.5 4 34.6 14.5 J · JZ
stacks 3.3 17 11.5 27.5 HV · HX
core 12 16.4 19.8 27.5 Stairs
stacks 22.8 17 34.6 27.5 HT
stacks 11.5 30 34.6 46 H
core 0 46 5.5 55 Stairs
stacks 11.5 52.7 34.6 68.6 H · HT
core 12.2 73.7 19.8 82.4 Stairs
stacks 25 71.5 34.6 94.8 H
room 2 85.5 23 96 Writing Center
room 39.5 11 59.6 27 Collaborative Classroom 2153
core 39.5 30 59.6 37 Restrooms
core 39.5 37 59.6 44.4 Stairs · Elevators
room 39.5 54 59.6 66.8 Instruction 2118A
room 39.5 66.8 53 82.4 Instruction 2118C
room 39.5 82.4 59.6 93 Instruction 2119A
stacks 61.8 7.8 78 25.4 Q · QE
core 81 16.4 88.9 25 Stairs
staff 90.5 16.4 100 28.5 Ombuds
stacks 61.8 28.5 74 46 QE · QR
stacks 74.6 28.5 80.2 46
booth 80.7 42 86.3 49.6 Booth
study 86.6 29 100 69.4 Quiet Study, Art & Design
stacks 61.8 54.7 74 72 R · S
stacks 74.6 54.7 80.2 72
group 73.3 73.7 81 82.4 2-200
core 81.3 73.7 90.5 82.4 Stairs
study 90.9 69.4 96 82.4 Jausz Room
staff 96 69.4 100 82.4
stacks 61.8 83 81 94.5 T
`,
  },
  {
    code: '1',
    name: 'Group studies, tech support',
    floors: '0 0 100 100',
    areas: `
group 10.5 0 26 5.5 1106 A·B
group 40 0 59.5 5.5 1107 A-D
study 40 7 60 30 Study Space 1107
core 40 30 60 39 Restrooms
core 40 39 60 46 Stairs · Elevators
core 38 53 59.5 82 Open stairwell
room 38.8 83 47.7 100 Instruction 1102
room 47.7 83 57.4 100 Instruction 1101
core 11.8 14.5 19 23 Stairs
group 19 14.5 27 23 1128
group 11 29 26.7 39 1105 A·B
core 0 40 6 48 Stairs
booth 19 40.5 24.4 47.5 Booth
booth 19 51 24.4 58 Booth
group 10.6 59.5 26.7 70 1104 A·B
booth 27.4 60 32 69 Booth
core 11.8 74 19 83 Stairs
group 0 58 4.5 89 1104 C-F
group 9.4 94.5 25 100 1103 A·B
staff 65 1 98 16 CT Digital Archive staff
core 65 16 86 24.5 Restrooms · Stairs
booth 69 42.5 75 49.7 Booth
room 75.6 37.5 86 49 Instruction 1136
room 75.6 49 86 61.7 Instruction 1137
staff 86.7 17.5 98 61 Reference staff
room 65.6 75 86 98 Technology Support Center
staff 86.7 61 98 90 Tech staff
`,
  },
  {
    code: 'P',
    name: 'Plaza: entrance, cafe, 24-hour study',
    floors: '11 0 49 24; 1 14.4 88.5 85.6; 88.5 42.4 99 57; 39.7 85.6 69 100',
    areas: `
open 11 0 49 22 Bookworms Cafe · 24-hour study
booth 14.4 1.5 20.2 9 Booth
room 2.5 14.5 11 28 Cafe
label 49.5 15 58.5 20 Entrance
core 21 24 42 34 Restrooms
core 21 34 42 42.4 Stairs · Elevators
room 5.5 42.4 19 57 Class of 1947 Room
label 20 44 41 55 New books
staff 1 57 40 85.6 Office of the Dean
room 44.5 48 52.5 60 Library Services
study 59.3 14.4 69 28 24-hour quiet study
core 73.8 14.4 79 28 RR
study 69 28 88.5 42.4 24-hour study P-169
label 60 44 88 52 Gallery on the Plaza
booth 59.3 54 69 61 Booths
staff 51 61 88.5 85.6 Access & Visitor Services staff
study 39.7 85.6 69 100 Auriemma Family Reading Room
label 89 44 99 55 North entry
`,
  },
  {
    code: 'B',
    name: 'Maker Studio, east entrance',
    floors: '0 0 100 100',
    areas: `
stacks 1.3 1.5 13 12.7 Federal
stacks 13.7 1.5 72 12.3 Federal Documents
room 73.4 0 100 22 Wellness & Meditation Space
stacks 1.3 12.7 13 29.6 CT Documents
stacks 13 22.7 19.7 29.6 900
group 20.3 21 27.7 31.5 B-149 A·B
label 50 14 72 21 Documents Reading Room
core 49 25.3 55.3 32.4 Stairs
stacks 58 22.2 73.4 32.7 Microform
room 48.7 35 59.4 48.6 Maker Studio
core 61.3 34.7 73.4 45.8 Restrooms
core 73.4 40.4 92.6 46.6 Stairs · Elevators
staff 92.6 22 100 64
booth 53.3 50 57.8 56.5 Booth
booth 53.3 58 57.8 64.4 Booth
core 76 56.5 87 61.5 Escalator
stacks 1.3 36 10.6 77.8 572 to 949
stacks 13 36.6 19.5 48.6 900
group 12.6 50 20 60.5 B-144 A·B
stacks 13 61 19.5 75.6 600 800
group 20.8 74.4 28 84.7 B-141 A·B
stacks 29.6 73.6 46.8 85.5 100 to 300
stacks 8.5 85.6 26.8 97.8 334 to 572
study 49.3 64.4 63 77.2 Leisure Reading Room
room 63 65 73.4 77.2 Stevens Gallery
core 49 77.5 55.3 84.9 Stairs
staff 55.5 77.2 66.5 84.9 UConn Police
stacks 48.5 88.3 55 97.2 Oversize
staff 73.6 64 100 100 Staff area
label 59 92 73 99 East entrance
`,
  },
  {
    code: 'A',
    name: 'Quiet study floor, journals',
    floors: '24.8 0 100 100; 0 45.8 24.8 100',
    areas: `
stacks 29.7 2.7 79 22.7 Journals A-C
stacks 81.2 2.7 92.5 22.7 C-E
core 91.9 27 100 37 Stairs
stacks 29.7 38 92.5 58.3 Journals E-P
stacks 29.7 67.7 71.8 89.3 Journals P-Z
stacks 71.8 67.7 92.5 89.3 Oversized journals
core 91.6 89.8 100 100 Stairs
core 0 45.8 24.8 54.4 Stairs · Elevators
stacks 3 74.5 24 87.8 Books A, U, V, Z
`,
  },
]

export const UNION_LEVELS: LevelSource[] = [
  {
    code: '4',
    name: 'Cultural centers, meeting rooms',
    floors:
      '318 40 470 200; 355 200 470 530; 470 40 740 252; 490 252 720 488; 718 252 872 320; 737 57 1490 292; 872 292 1490 360; 1488 98 1553 272',
    areas: `
room 318 40 470 200 Asian American Cultural Center
room 355 200 470 307
core 318 170 395 200 Stairs
room 355 307 470 530 PRLACC
core 395 485 470 530
room 470 40 638 200 Women's Center
core 638 78 737 200 Stairs
room 737 68 980 158 Student orgs
room 737 158 920 205
core 920 158 962 218
room 983 57 1268 218 Room 32
staff 983 145 1053 192 Office
group 1185 155 1230 218 Mtg
room 1268 80 1490 203 Rainbow Center
core 1268 158 1306 215
void 805 205 920 252
void 983 218 1248 252
void 1306 205 1422 252
room 490 252 690 288 Women's Center
void 490 288 720 443 Open to below
room 490 443 720 488 PRLACC
core 693 218 737 236
core 715 238 738 268
core 770 268 792 320
group 792 268 872 320 Meeting Room
void 872 292 1380 360 Open to below
core 1380 292 1437 360 Restrooms
core 1437 273 1488 340 Stairs
`,
  },
  {
    code: '3',
    name: 'Ballroom, meeting rooms',
    floors:
      '240 88 545 235; 278 235 393 530; 295 235 655 300; 393 300 612 497; 543 105 1320 296; 612 296 1318 383; 1318 110 1395 300; 1393 110 1545 265',
    areas: `
bookable 240 88 545 235 Meeting Rooms
core 330 163 405 235 Restrooms
core 240 205 312 235
core 543 125 630 235 Stairs
staff 630 125 835 237 Student Activities
staff 835 115 895 187
staff 850 187 925 228
staff 870 105 1080 247 Fraternity and Sorority Life
staff 1080 115 1110 230
staff 1110 125 1320 233
core 795 187 835 248
core 1117 190 1158 248
void 690 237 795 277
void 850 247 1117 277
void 1158 247 1260 277
room 278 283 393 530 Dining Innovation Lab
room 393 300 612 497 Ballroom
core 604 270 628 300
core 655 295 678 345
bookable 678 295 748 345
bookable 748 295 1218 383 Meeting Rooms
core 1218 315 1273 383 Restrooms
core 1273 300 1318 362
room 1393 110 1440 265 Balcony
void 1440 110 1545 265 Open to below
`,
  },
  {
    code: '2',
    name: "Dunkin', C-Store, info center",
    floors:
      '215 78 640 284; 233 284 403 332; 305 332 403 490; 403 282 595 490; 595 222 780 350; 640 84 1425 222; 708 222 1360 300; 772 300 1423 372; 1378 125 1485 300',
    areas: `
staff 215 80 295 190 One Card Office
core 215 190 277 222
staff 295 80 382 145
core 295 145 382 220 Restrooms
room 400 78 455 222 Veteran's Oasis
room 455 78 532 222 C-Store
core 532 78 640 220 Stairs
core 592 220 640 268
core 612 270 636 300
room 640 95 818 223 Student orgs
room 818 95 860 126
room 818 148 868 180
room 860 84 1003 124
void 870 140 1195 222
core 1018 126 1046 170
room 1060 84 1193 124 Student orgs
staff 1195 85 1425 125
staff 1393 125 1425 200
staff 1195 140 1380 225 Community Outreach
void 1425 120 1485 300
staff 233 275 307 332 Info Center
staff 307 275 330 332
room 305 332 355 490 Dunkin'
room 355 332 378 432
void 403 282 595 490 Open to below
core 452 282 550 302
void 708 222 1360 300 Open to below
void 780 300 1310 372
group 695 292 780 348 Meeting Room
core 1310 315 1372 372 Restrooms
core 1372 300 1423 372
`,
  },
  {
    code: '1',
    name: 'Food court, lounges, theatre',
    floors:
      '90 65 500 280; 90 280 478 475; 90 475 240 492; 478 215 1350 265; 478 262 555 322; 515 65 1290 215; 555 262 1290 345; 1350 55 1590 230',
    areas: `
open 90 65 500 280 Food Court
open 90 280 478 475
open 90 475 240 492
core 155 114 240 192 Restrooms
core 449 196 497 242
room 515 65 645 125 Game Room
room 515 125 580 215
staff 645 65 885 125 Student Union Offices
staff 905 65 1100 125
core 885 65 905 140
group 645 135 690 215 Mtg
core 690 135 730 230
label 730 135 895 215 South Lobby
label 895 135 1060 215 North Lobby
core 1060 135 1120 230
room 1100 65 1290 135 ODI Commons
room 1120 135 1290 215
study 555 262 860 345 Student Lounges
study 930 265 1037 345 Student Lounges
group 1037 265 1145 345 Meeting Room
core 1145 265 1235 345 Restrooms
core 1235 270 1290 345
room 1350 55 1590 165 Student Union Theatre
room 1415 165 1590 230
staff 1350 165 1415 230
`,
  },
]
