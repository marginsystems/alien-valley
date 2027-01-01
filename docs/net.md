# Net notes: src/net

`src/net/` lets several people share one valley. Everybody moves themselves. One computer, the keeper, also moves the
animals, the storm and the machines nobody drives.

The idea is in the section Together of [SECOND.md](../SECOND.md), the size limits are in
[ARCHITECTURE.md](../ARCHITECTURE.md). The relay is `marginsystems/owa-realtime`, its protocol is described there in
PROTOCOL.md. `test/net/relay.ts` is a small copy of it for tests.

## pack.ts

A state is a flat array of whole numbers, sent about ten times a second:

| Part            | When          | Numbers                                                       |
| --------------- | ------------- | ------------------------------------------------------------- |
| body            | always        | `flags, x, y, z, yaw, pitch, vx, vz, low` (`HEAD` 9)          |
| drive           | flag `DRIVES` | `which, n`, then n numbers of `ride.pack()`, at most 12       |
| storm           | flag `KEEPS`  | the 9 numbers of `packSky`                                    |
| parked machines | flag `KEEPS`  | how many (0 to 4), then for each `which, n` and its n numbers |
| animals         | flag `KEEPS`  | 3 numbers each, up to the end of the array                    |

- Units in the body: centimetres, cm/s, thousandths of a radian. `low` is the crouch in hundredths.
- `SEAT` 512: the flags from here on are a number of 5 bits, 0 on foot, else `1 + ride * 4 + seat`.
- `packSky`: `wave * 4 + called * 2 + trouble`, storms, `from` in thousandths of a radian, `since` in hundredths of a
  second, `next` in tenths, day, door open, number of animals, beat.
- `packSky` says where the storm is in its course, so that whoever comes in the middle of it sees the same storm.
- `beat` counts on with every packet. The relay passes on only what has changed, and silence has to mean that somebody
  is gone.
- `packAnimal`, first number: `id * 64 + kind * 4 + passer * 2 + young`, id 0 to 4095, kind 0 to 15.
- `packAnimal`, second number: x and z in steps of 4 cm, 14 bits each, so 327 m each way.
- `packAnimal`, third number: heading in 9 bits, speed in tenths of m/s in 8 bits, what it does in 3 bits: 0 nothing,
  1 feeds, 2 looks at who is near, 3 angry, 4 keeps its head down.
- `fitsAnimal`: beyond the edge of the packet the coordinate would stay pinned while the animal walks on. Such animals
  are not sent, and an onlooker lets them finish their exit locally.
- `pack(body, drive, keep)`: `drive` is `{ride, pack}`, `keep` is `{sky, parked: [{ride, pack}], animals}`.
- `open` returns null for anything that does not add up. Anything may come over a wire, so every number has its bounds
  here, and only here. New fields need theirs in `sane`.
- The upper bound of the flags means four machines with four seats. `since` up to 9999 s is more than any storm takes.

## room.ts

- `Room` is one room on the relay: who is there, what they send, coming back after a cut. It knows nothing of the game.
- `ticket()` gives `{server, ticket}` or null, `open(url)` a WebSocket. Clock and timers are passed in for tests.
- `Room.reach` without a ticket: there is no server for this game or the page is not on the arcade, so one plays alone.
  But a page too busy loading may miss the arcade's answer, for which the arcade waits eight seconds. While `hope()` is
  true it asks again, six times. Once it has been in a room it never gives up.
- The wait before the next try doubles from 2 s up to 60 s.
- Close code 4409: the same person came in from another page. The state becomes `elsewhere` and it does not reconnect.
- `Room.put` sends nothing while more than 16384 bytes wait in the socket. A line that is stuck gets no more on top.
- `Room.add`: ids of the relay are counters in base 36, so `order` says who came first. The state in a `welcome` has no
  time and is passed on with null.

## steer.ts

- `steer` moves an animal of another computer. Its own legs walk it to where it is said to be: feet stay on the ground,
  nothing slides.
- `doing(mind)` is the 3-bit number of `packAnimal` that says what an animal does.
- `steer(walker, goal, age, gaze)`: `goal` is `{x, z, yaw, speed, what}`, `age` the seconds since that was true (used up
  to 0.7 s), `gaze` what it looks at if it looks at something. It returns how many metres the animal is off.
- `lazy`: a standing animal is close enough within 0.45 m plus 0.22 times its hip height.
- A moving animal aims at a point ahead on the way of the goal, so that it comes in along the same line.
- For a goal that stands, it walks straight to the spot and brakes inside its turning circle. With a minimum walking
  speed it would orbit the spot.

## together.ts

- `Together` decides who is keeper. When the keeper goes, the next one takes over the same animals where they stand.
- `EVERY` 0.1 s between packets, 1 s while alone in the room.
- `SILENT` 1.6 s until a keeper counts as gone.
- `GONE` 2.6 s after handing over, animals of one's own that the keeper never named count as nobody's.
- `UNSAID` 24 packets without a word of an animal until it is gone. It counts packets, not seconds: a keeper whose
  computer stands still for a while has not lost its animals.
- `MANY` 60 animals at most. Each packet names 40 % of them, at least 5, in turn.
- `Together.decide`: the keeper stays keeper until they leave or look away. If two keep at once, the one who came later
  gives up after 0.35 s. If nobody does for 0.5 s, the one longest in the room takes over, people still on the title
  page last.
- `Together.hear`: what a newcomer is told first has no time yet. The next packet brings it.
- `Together.handOver`: what stood here already may be the very same animals, so they are lent out and matched by id
  before new ones are made.
- `Together.takeOver`: animals already on their way out must not become residents again when the keeper changes.
- `Together.follow(dt, hidden, atOnce)` runs every frame while somebody else keeps the animals. `hidden(x, z, size)`:
  nobody here would see something come or go there.
- `strays` are animals nobody speaks of. They walk on by themselves and go when nobody looks. A late packet can bring
  one back into the herd, so `flock` is checked first.
- `Together.known`: everything one needs to begin has come in.
- `o.you` is a player as the animals notice them. A machine frightens for the one at its wheel. Who only rides along is
  not noticed.
- `Together.say`: a machine nobody drives goes into every packet while it still rolls, else into every tenth one, for
  whoever comes in.
- `Together.leaveScreen` sends at once, because a page in the background may not get another moment.
- `Together.quiet`: nothing new from the keeper for more than 1 s.
- `Together.join` may be called while the valley is still loading. What the others say is kept until `enter`. There is
  one room for every valley number.
- Events: `{c: [animal id, call]}` an animal calls (0 talk, 1 alarm, 2 warn), `{h: player id, y: yaw, i: animal id}`
  somebody was run down, `{d: open}` the pod door, `{p: [x, y, z]}` a marked place in centimetres.

## track.ts

- `Track` is another player, played back a little late, so that packets may come in bursts or not at all.
- `LATE` 0.18 s behind. `JUMP` 7 m: nobody walks that far between two packets, so it is a new place and nobody flies
  there. Getting in or out of a seat counts as one too.
- `ON` 0.3 s: without news a player goes on by themselves, slowing down, never farther than 0.3 s at the last speed.
- `Track.take(b, at, now)`: `at` is seconds on the relay's clock, `now` seconds on ours.
- `Track.off`, the distance between both clocks, is taken from the quickest packet and only creeps towards slower ones
  (0.4 % a packet). Taken anew with every packet it would bring back the very unevenness it is there to remove. More
  than 2 s off sets it anew.
- `Track.at(now)` is where they are for the eye now, or null before the first packet.
