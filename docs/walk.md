# Walk: a biped movement engine

`src/people/walk` makes a two-legged body walk, run, stand and jump in code, without clips. The game uses it through
`src/people/plain.ts` when the recorded movement is not there.

- Origin: [marginsystems/threejs-game-rendering](https://github.com/marginsystems/threejs-game-rendering). Licence:
  MIT, Copyright (c) 2026 Margin Systems. The text is in [LICENSE](../src/people/walk/LICENSE) and has to stay with
  the code.
- The code knows only flat floors. `plain.ts` lays the result onto the ground of the valley, see
  [people.md](people.md).
- This game uses `Locomotion` for standing, walking and running, and `describe` for the body. Jumps of the explorers
  come from `Motion.fly` in `src/people/motion.ts`. `jump`, `land`, `grip`, `createRig`, `applyPose`, `footPoint`,
  `topSpeed` and `pelvisYawAt` are not used here.
- The studies behind the numbers are listed in `references/gait.md` of the original repository. That file is not in
  this one. The upstream "motion check", which measures the finished pose against `LIMITS`, is not here either.

## Conventions

- Axes: +Y up, +Z forward, +X the character's left. Metres, seconds, radians, unless an entry says degrees.
- Every bone rests with an identity rotation, upright, arms down. So an angle in the code is an anatomical angle.
- Lengths are for a hip-to-floor leg of 0.93 m (`REFERENCE_LEG`) and grow with `scale`.
- `sign` or `side` of a leg is +1 for the left one, -1 for the right one.
- Pitch of a foot is positive with the toes up. The angle `ANKLE` of a leg is the other way round: positive is plantar
  flexion (toes down). `LIMITS.ankle` again counts dorsiflexion (toes up) as positive.
- `phase` is the cycle of the left leg from 0 to 1. It stands from 0 to `duty`. The right leg is half a cycle later.
  One stride is two steps.

## curves.ts

- `through(xs, ys)`: monotone cubic through measured points. It never overshoots a measurement, so a value between two
  studied speeds stays between the two results.
- `quintic(t, h, p0, v0, a0, p1, v1, a1)`: from value, rate and acceleration at one end to those at the other, over a
  span of `h` seconds, with `t` from 0 to 1.
- `smoothest(s, p0, v0, a0, p1, v1, via)`: the smoothest curve on `s` from 0 to 1 that leaves and arrives with a given
  value and rate, starts out close to a given acceleration, and passes near a few points on the way.
  - Smoothest means the least total jerk, which is how people move a limb (Flash and Hogan 1985).
  - `via` is a list of `[s, value, weight, level]`. A weight of 0 ignores the point, 1e7 and above passes through it.
    `level` is the same for a zero rate, so the point becomes the top of the curve.
  - `START` is the pull towards the given starting acceleration.
  - Unknowns are value, rate and acceleration at each point, then the acceleration at both ends. The matrix is
    symmetric and positive definite, so elimination needs no pivoting.
  - The buffers have room for three points in `via`. A fourth one would not fit.
- `softPlus(x, width)`: `max(0, x)` with a rounded corner of the given width.
- `follow(state, target, dt, tau)`: critically damped follower. The state is `{x, v}`. Stable for any `dt`.

## footing.ts

- A movement is a list of footholds. Walking and running alternate the feet, a hop uses the same foot again, a jump
  with both feet plans two at once. Each one is chosen when the foot leaves the ground and follows the same rules:
  - Own side: the feet do not cross. Side by side there is room for both shoes.
  - Reach: close to where the body comes past, so the leg can carry it.
  - Turn: a foot opens outwards with ease and turns in only a little.
- `FOOTING`, metres for a leg of 0.93 m:
  - `beside`: between the middles of two feet that stand next to each other.
  - `inline`: the same with one foot well in front of the other.
  - `sideways`: longest sideways part of a stride before the hips turn along.
  - `reach`: share of the leg length a foot may be away from where the hip needs it.
  - `toeIn`, `toeOut`: radians against the other foot.
- `foothold(spot, other, side, yaw, ideal, leg, scale)` moves `spot` `{x, z, yaw}` to the nearest place that follows
  the rules. `other` is where the other foot stands or is about to land. `yaw` is the direction of the pelvis at that
  moment. `ideal` is the point on the floor below the hip in the middle of the step.
  - The rules have a rank. Reach outranks not crossing, because a leg that cannot carry the body is worse than a
    crossed step. Not coming down on the other shoe outranks reach. The solver checks the spot against the real leg
    afterwards and pulls it in if knee and pelvis cannot make up for it.
- `sidestep(stride, scale)`: the largest angle that may be left between hips and travel, so that no step has to cross
  the other leg.
- `LEG_SHAPE`: thickness of a leg as `[segment, radius at its start, radius at its end]`. The upper third of the thigh
  is left out, there the legs touch.
- `closest(a, b, c, d, p, q)`: closest points of the segments a-b and c-d. It leaves them in `p` and `q`, with the
  share along each segment in `p.along` and `q.along`.

## gaits.ts

- Human gait as a function of speed. Everything is measured on, or scaled to, a leg of 0.93 m. Another leg uses
  dynamic similarity: the same `v / sqrt(g * leg)`, lengths in proportion to the leg, time in proportion to its square
  root. A tall and a short runner then move differently at the same speed, the way people do.
- `walk`, `run`: one entry per quantity, at the speeds `WALK` and `RUN` (m/s). Angles in degrees, lengths in metres.
  - `cadence`: strides per second. In a walk it grows with the root of speed.
  - `duty`: share of the cycle a foot stands. Measured: 62% at a comfortable walk.
  - `reach`: share of the stance travel that lies ahead of the hip.
  - `width`: stride width. Measured in a run: 0.10 to 0.08 m.
  - `hipHeight`: share of the standing hip height.
  - `bounce`: half of the rise and fall. In a run it is 0 because it follows from gravity, see `flight`.
  - `sway`: half of the way the hips go from side to side.
  - `kneePeak`, `kneeAt`: most knee flexion in the swing, and at which share of it. Measured: 60 at a comfortable
    walk.
  - `thighPeak`, `thighAt`: the same for the thigh. In a walk it is measured from the vertical, and it peaks late so
    that the thigh rises and settles without a jerk. In a run it is the hip flexion less the tilt of our pelvis (about
    8 degrees), and late enough for the thigh to follow a sine, as it does in runners.
  - `landPitch`: toes up at heel strike. `offPitch`: heel up at toe-off.
  - `flatAt`, `riseAt`: shares of the stance at which the foot lies flat and at which the heel starts to rise. `rise`
    is an exponent: how late the heel rises within that window.
  - `pelvisYaw`: half range. Measured in a run: 14 to 17 in total. `pelvisList`, `pelvisTilt`: drop to the side, tilt
    forward.
  - `lean`, `chestYaw`: forward lean of the trunk, turn of the chest against the pelvis.
  - `shoulder`: centre of the arm swing, extension negative. `shoulderSwing`: half range, measured 25 to 30 in total
    for a walk.
  - `elbow`, `elbowSwing`: the same for the elbow, measured 14 to 17 in total for a walk.
  - `abduct`, `inward`: how far the arms are held out, and turned in.
- Taken from measurements are, for `walk`: `cadence`, `duty`, `kneePeak`, `thighPeak`, `pelvisYaw`, `shoulderSwing`,
  `elbowSwing`. For `run`: `cadence`, `duty`, `width`, `kneePeak`, `thighPeak`, `thighAt`, `pelvisYaw`. The rest is
  fitted to keep the measured joint angles.
- `DIRECTIONS`: going backwards or sideways is a different movement. The values are relative to forward travel at the
  same speed (`duty` is added, the others multiply). Backward values follow Arata's comparison at matched speed:
  stride 2.50 against 3.60 m, stance 31 against 27%, knee 83 against 119 degrees.
- `TRANSITION`: m/s between which a walk turns into a run. Half of the movement is a run at 2.05 m/s, Froude number
  about 0.46.
- `gaitAt(speed, leg, forward, out)`: `forward` is the cosine between travel and pelvis: 1 forward, 0 sideways, -1
  backward. The weights of the three always add up to one.
  - Walking backwards is close to forward walking played in reverse: the toes land first and the heel leaves last.
    Sideways steps land on the ball.
- `flight(phase, duty, cadence)`: height of a running body around its mean, metres. In the air it is a projectile. On
  the ground the leg pushes like a spring: nothing at touchdown, most in the middle, nothing at take-off, and in total
  exactly as much as gravity takes away over the whole step. `peak` is in body weights.

## leap.ts

- The height of the hips through a jump or a hop, relative to standing. On the floor the legs shape it, in the air
  only gravity does. Every part takes over height, speed and acceleration of the one before. A state is a list of
  height, speed and acceleration.
- `dip(from, depth, to, down, up)`: through one low point `depth` below standing. Its acceleration follows from the
  change of force being the same on both sides, so the push grows out of the crouch.
- `fastest(path)`: the hardest the body falls on the way down, m/s². Past gravity the floor would have to pull.
- `windup(from, depth, to)`: crouch and push off, as quickly as a body can fall into the crouch (at most 0.8 of
  gravity).
  - Legs that let go low, or are bent already, need a deeper crouch.
  - `push`: a body still pushed up by the last step loses that push first, within 0.2 s. Stretched over the whole
    crouch it would rise instead.
- `touchdown(from, depth, rise)`: come down and stand up again. Hips that are low already still need some room to stop
  in. A slow landing is over before gravity could carry the hips past that room.
- `rebound(from, to, time)`: down and up again without a rest, as in hopping.
- `sinks(depth, speed)`: the time for a rebound that sinks by `depth` when it comes down and goes up at `speed`.
- `ballistic([height, speed], land)`: thrown up until the hips are back at the height `land`.
- `glide(u, quick)`: a share that starts and ends `quick` times faster than it would evenly and takes its time in
  between.

## limits.ts

- `LIMITS`: joint limits in degrees. The solver output is held to this table.
  - CDC: Normal Joint Range of Motion Study, ages 20 to 44, the lower of the two means. AAOS: clinical reference
    values for joints the CDC did not measure.
  - `hipFlexion`: CDC flexion, AAOS extension (negative). `hipAbduction`: AAOS, adduction negative. `hipTwist`: AAOS,
    internal and external rotation.
  - `kneeFlexion`: CDC. Zero means a straight leg, never beyond it.
  - `ankle`: plantar flexion (negative) from the CDC. Dorsiflexion under load reaches 26 to 27 (Fukuchi 2017).
  - `toeExtension`: AAOS, first metatarsophalangeal joint.
  - `shoulderFlexion`: AAOS extension (negative), CDC flexion. `elbowFlexion`: CDC. `shoulderAbduction` has no source
    noted.
  - `wristFlexion`: AAOS, extension negative. `wristDeviation`: AAOS, radial negative and ulnar positive.
  - `neckYaw`: AAOS. `spineYaw`: AAOS, thoracolumbar rotation.
- `limit(name, degrees, soft)` eases values close to a limit into it. A hard clamp would stop the joint in one frame,
  which is the snap this table exists to prevent. Only the straight end of knee and elbow is a hard clamp.

## locomotion.ts

One phase clock runs both legs, the trunk and the arms. There are no clips and no pose filter.

- Stance: the foot is locked to a point in the world and rolls from heel to ball to toe. Inverse kinematics bends the
  knee to reach it.
- Swing: hip and knee angles are driven, the foot follows from forward kinematics. Each joint leaves with the angle,
  speed and acceleration it had at toe-off and arrives with the ones the planted leg will need at touchdown.

### Calling it

- `new Locomotion(body, {style, x, z, yaw})`: `body` comes from `describe` in `rig.ts`.
- `update(dt, next)`: once per frame, with the state the game already owns: position, facing and velocity on the
  ground plane. `look` turns the head and is optional. Inside, it works in steps of at most 1/120 s. Returns `pose`:
  `position` of the hips and world rotations by bone name.
- `jump({height, feet, times})`: `height` metres off the toes. Standing, both feet push and land. Moving, one foot
  pushes and the other one lands. `'left'` and `'right'` hop on that foot, or leap off it at a run. It starts with the
  next foot that can push and lands where the body is going to be. `times` repeats a jump on the spot or a hop without
  a rest. A leap out of a walk or a run goes back to the stride, so it is always a single one.
- `land()`: the next landing is the last one.
- `grip`: how well the body can still change its way, 1 is fully. From the push to the landing there is nothing to
  steer with, between two hops there is a little.

### Data

- Angles of a leg, in this order: `FLEX`, `ABDUCT`, `TWIST` at the hip, `KNEE`, then the foot relative to the shin
  (`ANKLE`, `ROLL`, `FOOT_YAW`) and the hinge of the toes (`TOE`).
- `via`: points each joint passes in the air, `[share of the swing, angle, weight, level]`, for `smoothest`.
- `leg.hand`: ticks for which a new plan is still being taken over.
- `REST`: what arms and trunk do while standing, degrees. They ease from here into the gait and from one gait into
  another.
- `FOLLOW_THROUGH`: delays in cycles. The pelvis leads, then come chest, shoulder, elbow, wrist.
- `LANDING`: share of the planted leg's joint speed a foot already has when it lands. The rest is the impact, which a
  real knee takes up as well.
- `SOFT`: share of the leg length kept back while a foot in the air is out of reach.
- `AHEAD`: how many steps of 1/120 s to look ahead for a joint that is about to reach its end.
- `HANG`: degrees of the leg that does not hop. `TRAIL`: of the leg behind as a leap comes down.

### FEEL: tuning of walking, running and standing

Time constants, seconds:

- `tempo`: smoothing of the travel velocity used for the gait. `engage`: blending the cycle in from standing still and
  out again.
- `facing`: the body follows the facing of the game. `hips`: turning the pelvis towards the direction of travel.
  `wait`: the pelvis follows what the planted feet allow. `lean`: the lean of the body. `gaze`: the head.
- `arms`: arms and trunk take up a new way of moving. `slip`: a leg in the air takes over a new plan. `coast`: a joint
  stops when nothing drives it.
- `settle`: the pelvis gives way, and comes back up. `heel`: how long a heel stays up after the ankle ran out of
  range. `shift`: the roll of a foot leaves the clock for the body.
- `plan`: a foothold moves to a better spot. `aside`: a leg moves out of the way.

Looking ahead, seconds:

- `surge`: speeding up, for the choice of the gait. `intent`: the hips. `lead`: how much turning a foot is placed
  ahead of the body.
- `brink`: moments ahead at which a leg may run out of length. `trust`: how much less such a guess counts per second
  it looks ahead.
- `foresight`: how long a change of speed or direction is expected to go on.

Angles:

- `openIn`, `openOut`: radians the pelvis turns past a standing foot, over its inside and away from it.
- `maxLean`: radians the body leans at most. `leanGain`: share of the physically balanced lean angle.
- `spare`: degrees a knee may be straighter in the air than at its landing. `yield`: degrees over which it eases into
  that.
- `straightest`: degrees of knee flexion kept at full reach, walking and running. `brace`: more degrees of it while
  braking hard.
- `lock`: degrees of knee bend a standing leg is about to have left when it lifts. `cross`: degrees a standing leg may
  lean across the body before it lifts.
- `roll`: radians per second a planted foot may roll at most. `lower`: the same for lowering its heel.
- `stepYaw`: radians a resting foot may be turned off before it steps.

Lengths:

- `sag`: share of the leg length the pelvis comes down to keep a foot on the floor. `give`: metres it comes down for a
  long step. `reach`: metres over which it gives way before a leg is straight.
- `stepError`: metres a resting foot may be off before it steps.
- `apart`: metres of air kept between the legs. `shy`: metres before that at which a leg starts to give way. `cut`:
  metres a leg swings wider while the body changes direction.
- `ownSide`: metres of detour a foot takes to pass the other one on its own side.

Shares:

- `stay`: share of the stance a foot is held down for when it is the only one. `leave`: the same while the other foot
  stands as well.
- `replan`: share of the swing in which a foot may change the side on which it passes the other one.

### LEAP: tuning of jumping and hopping

Lengths in metres, for a leg of 0.93 m.

- `depth`: crouch: the least, more per metre of height, the most. `absorb`: the same for the landing. `one`: factor
  for a single leg, which bends less.
- `toes`, `ball`: degrees the heel is up at take-off and at touchdown. `off`, `on`: degrees of knee flexion at
  take-off and at touchdown. `pushed`: knee flexion at the take-off of a leap, where the body moves on.
- `force`: times gravity a leg pushes a leap up with at most. `heel`: share of the crouch at which the heels start to
  rise.
- `hop`: seconds on the floor between two hops, more for higher ones. `sink`: metres the legs give at most between two
  of them, both legs or one.
- `over`: how far the body moves over a single foot, as a share of the way to it.
- `back`: metres the hips go back for each metre they go down. `bow`: radians the trunk bends forward for each metre.
- `coast`: seconds a joint takes to stop after the push. `land`: share of the joint speed of the landing a leg already
  has.
- `stride`: longest push from one step, seconds. `shortest`: seconds a foot needs at least to push the body up again.
- `behind`: share of the leg length a foot may trail as it leaves. `pace`: a leap uses at least the stride of this
  speed, m/s.
- `spin`: radians per second a body turns in the air at most. `turn`: share of the usual room for a turn while the
  feet push. `twist`: radians the shoulders may turn ahead of the hips.
- `patience`: seconds a jump waits for a turn to end. `steady`: m/s² of speeding up or braking at which it waits as
  well. `still`: the same for a jump on the spot.
- `risen`: metres below standing at which a landing counts as over. `single`: metres one leg can throw a body up at
  most.
- `fast`: m/s at which hopping along on one leg ends. `moving`: m/s from which on a jump comes out of a step.

### Pelvis and trunk

- `#pelvis(..., later)`: solves the pelvis for any phase and root position, so that a landing can be solved against
  the pelvis as it will be then. Pass a `later` other than 0 for every pose that is not the current one. With 0 it
  also stores `this.low`, which trunk, arms and a hanging leg read.
- A jump sets the height of the hips itself. After the landing it fades out of the gait.
- `#ahead`: speeding up, braking and turning fade out, nobody keeps doing them for a whole step. In a jump the hips
  turn by themselves and come to rest for the landing.
- `#step`: the body has weight, so it turns a moment after the game does. While a jump holds the hips, the shoulders
  do not run ahead of them.
  - The pelvis turns towards the travel, chest and head keep facing where the player looks. So a strafe twists at the
    waist.
  - The hips open before the body moves off to the side. Braking alone is no wish to go the other way. Forwards or
    backwards: in between, the way that turns the hips less.
  - Up to 25 degrees off the hips still is running straight ahead.
  - Nobody walks into a run. The first step already belongs to the pace the body is speeding up to.
  - Speeding up, braking and a leg that runs out of reach take quicker, shorter steps. Legs that brake a run take the
    load with bent knees. A body that changes direction hard keeps its legs further apart.
- `#wait`: the pelvis cannot turn further than the planted feet let it. It waits for the next foothold while chest and
  head already look the new way. Over the inside of a foot there is less room. Feet that push the body up hold it. In
  the air it turns freely, but no faster than one can throw it round, and comes to rest for the landing.
- `#upper`: muscles need time to take up a new way of moving. The legs have to follow the ground at once, arms and
  trunk do not.
  - The chest turns against the pelvis and keeps the shoulders level. An arm swings with the opposite leg. Shoulder,
    elbow and wrist reach the end of the swing one after the other.
  - The head keeps its direction in the world. It nods by a fraction of a degree against the rise and fall, as eyes
    held on a distant point would.
  - In a jump the arms go back in the crouch, throw up with the push and come down to balance the landing. A high jump
    throws them over the head, small hops keep the elbows bent.

### The standing leg

- `#stride` goes in a fixed order: landings, take-offs and the plan for the leg in the air, then the pelvis, then the
  planted legs, then the swinging one. Once a foot is kept for this step it does not let go. What the knee cannot
  give, the pelvis does.
- `#pitch`: foot pitch through the stance: land, flatten, rise. A corrective step on the spot hardly rolls.
- `#progress`: the clock leads, but the heel must rise when the body has passed the foot, not when a timer says so.
  While speeding up or braking the two differ.
- `#roll`: puts the ankle where the rolling foot carries it. The sole rolls over the heel, lies flat, hinges at the
  ball and at the end rolls over the toes. No foot rolls faster than a sprinter's push-off. The calf lets the heel
  down, it does not drop it.
- When a foot lets go before its time:
  - Out of reach, for example under hard acceleration: a runner leaves the ground. A walker waits for the other foot,
    unless a joint of the trailing leg has come to the end of its range.
  - A leg that is being pulled straight. A runner takes off with a bent knee, never from a leg that locks.
  - Instead of the body sinking to the floor to keep a foot down.
  - A foot that has only just landed stays, unless the other one stands too.
- `#soon`: the knees give way before a leg is stretched, not when it already is.
- `#twist`: a planted foot turns with the body only past the range of the hip. It then pivots on the ball with the
  heel slightly raised, instead of sliding. The heel comes up first. While it is down, turning would drag it.
- `#plant`: if the hip is still too far away after the pelvis has settled, the foot rolls a little further, over the
  ball when it trails, over the heel when it is in front. The contact point never moves.
  - The heel comes up when the shin leans further than the ankle can bend. It stays up for a moment, because the body
    is about to move past the foot.
- `#schedule`: standing still, the clock only runs to bring a foot back under the body after a stop or a turn. It
  starts with the foot that is behind, or the one on the side of travel.

### The leg in the air

- `#aim`: where the pelvis will be when this foot lands, plus the lead it needs so that the body travels over it
  during stance. It allows for some of the turn that is still to come. Sideways the leading foot steps out and the
  other one closes up to it. Braking plants the foot further out in front, pushing off further back. Each foothold has
  to suit the one before it: where the other foot stands, left from, or will land first.
- `#within`: nobody steps where the leg does not reach. The pelvis can give way a little, the rest comes off the step.
  Out of a leap the pelvis falls already, there the leg has to reach by itself and with a bent knee.
- `#plan`: the other foot can change the plan from one frame to the next. The spot moves over smoothly, or the leg in
  the air would jump along with it.
- `#lift`, `#leave`, `#aloft`: record where every joint was one step ago and how it was moving. The swing starts from
  there, so the leg does not pause as it leaves. A leg that hung in the air begins its step from there, not from the
  floor.
- `#swing`: forwards and backwards the hip drives the leg (`#recover`). Sideways, for a small corrective step, and for
  a foot that left early without a push from the toes, the path of the foot leads (`#carry`). There the joints first
  run on as they were moving at take-off and coast to a stop, so a knee that was opening does not lock.
- `#blend`: a leg that gets a new plan in the middle of its swing goes on as it was moving. The difference to the plan
  fades, in place and in speed.
- `#arrive`: solves the planted leg at touchdown and one step after it. That gives angle and speed each joint has to
  arrive with.
- `#recover`: the thigh swings through to its measured peak, the shin folds behind it to its own peak, then both reach
  for the landing. A step backwards is the same in reverse: the thigh lets go first and the shin folds late.
  - Backwards the thigh has no peak to reach. It stays up until the shin has folded, or the foot would drag.
  - The knee stays soft before touchdown, never locked straight.
  - Between two wide footholds the leg stays wide, it does not swing in.
  - A folded shin swings sideways when the thigh is twisted, right into the other leg. So the thigh untwists before
    the shin comes past.
  - The push ends with the contact, so the foot stops pointing right after it.
- `#carry`: the foot leaves its old spot at rest and arrives at the new one at rest. It brakes late, and in a run
  leaves early, together with the body it belongs to. Otherwise the leg would have to reach for a spot the hip is not
  near. Take-off and landing are the rolling foot of the stance, so nothing changes at either end.
  - The foot turns early. Past half a turn it keeps going the same way round.
  - It goes up fast and down slowly. A short step stays low.
  - The toes straighten in the air. They may not dip below the ball for it.
  - The foot is often over its spot before the body is. The knee waits about as bent as it will land, it does not lock
    to get there first.
- `#around`: the straight way to a foothold can lead through the standing foot. Then the foot takes a curve around it,
  on the side where the way is shorter, with a preference for its own side. The plan can still change while the foot
  is far from the other one.
- `#apart`: a leg in the air swings around the other one, never through it. The whole leg opens at the hip, knee and
  foot keep their angles. A point high on the leg moves less. A leg already past the other one on the far side is not
  pulled through. The hip muscles build this up over a few frames, whatever happens.
- `#clear`: keeps the shoe off the floor. A banked foot touches with an edge first.
  - The ankle lifts the toes first, that is what it does in every step. Only what is left goes to the big joints.
  - A foot out in front rises with the hip. Behind and below the body the knee folds. A nearly straight knee would
    have to jerk for a centimetre.
  - The ankle can come to the end of its range on the way. The toes then hang lower again and the leg lifts a little
    more, hence the loop.
- `#limitLeg`: every joint stays in its range. A joint that was past it at take-off comes back within the first
  quarter of the swing, so that the first frames continue the stance. The angles count from a level pelvis, the limits
  from the real one, which tilts and drops to one side. So the difference is taken along.
- `#reachLeg`, `#bend`: two-bone solution. The knee points between the pelvis and the foot. In the air `soft` metres
  are kept back, so a foot out of reach trails its path instead of snapping the knee straight.

### Jumps

- `#ready`: starts a jump once its feet are on the floor.
  - Nobody takes off in the middle of a sharp turn or change of speed. A body that is only setting off leaps out of
    its first step instead.
  - A step pushes for as long as the foot stands, so a jump on the move starts with a fresh one. A foot too far behind
    cannot push, the next one can.
  - First the legs catch the last landing. A single one stands up again too.
  - To hop on the spot, the body first comes to rest near that foot. From two feet it first moves over the one that
    hops, then the other one lifts.
  - Nobody hops along at a run, it becomes a leap off that foot. Sideways and backwards that is so from a lower speed
    on.
  - The faster it goes, the shorter the foot can stay below the body.
- `#bound`: a leap out of a walk or a run is a stride with a longer time in the air. The clock of the gait keeps
  running, only slower while nothing touches the floor. The push is over when the foot is as far behind as a leg can
  reach. A short contact leaves less time to push. It comes down at the height the next step starts from.
- `#tempo`: how far the clock goes in one step of a leap. The legs leave and arrive as fast as in a stride and take
  their time in between.
- `#share`: the leg in front has the push and the flight for its swing, the one behind starts after the landing.
- `#settle`: back to the gait. What the body falls faster than a step does, the leg takes up.
- `#crouch`: a body that is drifting off its feet has no time for a deep crouch. From a shallow one legs can only push
  so hard, so the jump gets lower.
- `#leaving`: the further the body has moved from its feet, the lower the hips can be at take-off. The heel of a foot
  in front of the body cannot come up as far.
- `#again`: from one hop into the next, short enough that the foot stays within reach and the legs do not fold.
- `#fly`: the heel comes down after a landing and goes up as the legs open. It stops rising where the ankle has no
  room left. A foot that has just struck with the heel rolls down first. A straight leg has nothing left to push with.
  Without the speed to leave the floor it stays down.
- `#spot`: a foot comes down below the body, a little ahead of it when it is moving.
- `#gather`, `#trail`, `#hang`: the push fades out, the leg folds as far as the time allows and opens again for the
  floor. The leg that pushed a leap off stays behind, already on its way forward as the other one lands. Backwards it
  stays in front. The leg that does not hop hangs with a bent knee and gives a little with every hop.

## pose.ts

- `BONES`: bone names of the rig, parents before children. `createRig` relies on that order.

## rig.ts

- `PARENTS`: a 21-bone skeleton made for code instead of for captured clips. No bind pose, no bone roll and no T-pose
  correction in between.
- `REAR`, `FRONT`: side outline of the sole as `[forward, up]`, metres. The rear part counts from the ankle's floor
  point, the front part from the toe hinge. Taken from the tread of the running shoe the original's sample characters
  wear. `plain.ts` passes the outline of the suit's boot instead.
- `describe({...})`: what the solver needs to know about a body, metres.
  - `thigh`, `calf`: lengths. `ankle`: height of the ankle joint over the floor.
  - `hip`: the left hip joint in the frame of the hips bone.
  - `ball`: height and forward distance of the toe hinge from the floor point below the ankle.
  - `wide`: half the width of the sole. `girth`: how thick the legs are, 1 is normal. `broad`: degrees the arms are
    held further out.
- `createRig({shoulder})`: `shoulder` is the distance of the shoulder joint from the middle.

## sole.ts

- `rocker(points, round)`: rolls a sole over the floor without slipping. `points` is the outline seen from the side as
  `[forward, up]` in metres, relative to the pivot the segment hangs from. The returned function takes a pitch in
  radians, toes up positive, and writes the pivot's travel and height to `out`.
- How it works: H(a) is the height of the pivot when the lowest point touches the floor. A body that rolls without
  slipping moves its pivot by -H for each radian, so one integral places it.
- H is smoothed over a few degrees (`round`, in half degrees to each side). That rounds the corners of a polygonal
  sole, otherwise the knee would jerk at every corner. The window closes at pitch zero, so that a flat foot rests
  exactly on the floor.
