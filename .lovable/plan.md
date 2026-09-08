# Why your 4-pass build-up did not show as a sequence

Yes, the tagging work through Phase 7.8 is finished. The problem you hit is in the sequence engine, not in tagging.

## What I found in the "TEST" match

The match holds 9 tagged events (2 deleted), tagged on 5 different days: crosses and passes at video times 7s, 47s, 58s, 61s, 1m49s, 11m11s, 31m39s. All are our team, all in the first half.

The engine's rule today: a possession ends only when a terminal event is tagged (unsuccessful pass/dribble, ball lost, shot, goal, offside, foul, corner conceded, period end) or a new restart/regain begins. Successful passes simply continue the current possession — with no limit on the time between them.

Consequence for your test:

- Your 4 consecutive successful passes never end, so the engine keeps the possession open and glues them together with unrelated passes tagged on other days into one long, meaningless sequence.
- That merged sequence starts with a pass, so its start is "unknown" (partial) and its type falls out as unclassified — which is why it does not appear as the clean goalkeeper → defender → midfielder → winger → striker build-up you expected.
- The receiver you tag is never used to check that the next pass was played by the player who received the previous one, so the engine has no second signal that the chain is continuous.

This is not caused by your tagging and no stored data is wrong.

## Fix (Phase 7.10 — engine and presentation only)

1. Add an explicit possession break to the engine
   - Break the possession when the gap between two consecutive events exceeds a break threshold, measured only on trustworthy timing (video time, then match clock). Default: 20 seconds; still one configurable constant in the engine.
   - When timing is only coarse (same minute/second slot) or tag-order, keep today's behaviour and mark the boundary as ambiguous instead of inventing a break.
   - New end reason `possession_gap` (a break in tagging, explicitly not a turnover or a loss).

2. Use the tagged receiver as a continuity signal
   - When the receiver of the previous pass is tagged and the next on-ball action is by a different player who is not that receiver, and there is also a timing gap, treat it as a new possession.
   - Never break on the receiver alone, and never guess a receiver when none was tagged.

3. Make short chains classify honestly
   - A pass-started chain that begins in the defensive third and contains 2+ own on-ball actions is build-up even when the start reason is unknown (today only regain/restart/goal-kick starts qualify), so a tagged goalkeeper-to-striker chain reads as build-up instead of unclassified.
   - Unknown-start sequences stay counted as partial, exactly as agreed.

4. Show the break in the workspace
   - The sequence list and detail show `possession_gap` as "Tagging gap" with the gap length, so an analyst can see the sequence ended because tagging stopped, not because the ball was lost.

## Not changed

Database, taxonomy, stored events, coordinates, outcome classification, shot resolution, video resolver, autosave, offline queue, revisions/history, Match/Player/Team/Visualization calculations. Historical matches are still rebuilt at read time only.

## Verification

- New unit tests: gap break, coarse-timing safety, receiver continuity, defensive-third build-up classification, no new turnovers created.
- Re-check the TEST match: your 4 consecutive passes must appear as one build-up sequence, separate from the events tagged on other days.
- Run the full test suite, typecheck and production build.
