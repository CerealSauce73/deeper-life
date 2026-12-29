import { useState } from "react";
import {
  AGENTS,
  GENRES,
  RELEASES,
  ROLES,
  VENUES,
  auditionChance,
  auditionProblem,
  careerOf,
  showTitle,
  type AgentTier,
  type Craft,
  type Genre,
  type Release,
  type Role,
  type Venue,
} from "../game/showbiz";
import {
  ATH_NAMES,
  draftChance,
  draftProblem,
  isSolo,
  proSalary,
} from "../game/athlete";
import { fmtMoney } from "../game/util";
import { count, pct } from "./format";
import { ActionButton, type PanelProps } from "./Panels";
import { ProHistoryCard, YouthCareerCard } from "./YouthSports";
import { ProCareer } from "./ProCareer";
import { SportsWorld } from "./SportsWorld";

const Meter = ({ label, value }: { label: string; value: number }) => (
  <>
    <div className="stat-head small">
      <span>{label}</span>
      <span>{value}%</span>
    </div>
    <div className="bar thin">
      <div
        className={`bar-fill ${value >= 60 ? "high" : value >= 30 ? "mid" : "low"}`}
        style={{ width: `${value}%` }}
      />
    </div>
  </>
);

export function ShowbizPanel(props: PanelProps) {
  const { game } = props;
  const [craft, setCraft] = useState<Craft>(() =>
    careerOf(game, "acting") && !careerOf(game, "music") ? "acting" : "music",
  );
  const c = careerOf(game, craft);
  const age = game.character.age;
  const label = (text: string, why: string | null) =>
    why ? `${text} (${why})` : text;
  return (
    <>
      <div className="segmented" style={{ maxWidth: 320, marginBottom: 10 }}>
        <button
          className={craft === "music" ? "active" : ""}
          onClick={() => setCraft("music")}
        >
          Singing
        </button>
        <button
          className={craft === "acting" ? "active" : ""}
          onClick={() => setCraft("acting")}
        >
          Acting
        </button>
      </div>
      <div className="panel-grid three">
        <div className="info-card">
          <h4>
            {c
              ? showTitle(c, craft)
              : craft === "music"
                ? "Not singing yet"
                : "Not acting yet"}
          </h4>
          {c ? (
            <>
              <Meter
                label={craft === "music" ? "Voice" : "Acting skill"}
                value={c.skill}
              />
              <Meter label="Buzz" value={c.buzz} />
              <p className="small">
                {count(c.fans)} fans
                {c.royalties
                  ? ` · ${fmtMoney(c.royalties)}/yr ${craft === "music" ? "royalties" : "residuals"}`
                  : ""}
              </p>
              <p className="muted small">
                {[
                  c.genre && GENRES[c.genre],
                  c.label
                    ? `Signed to ${c.label.name}`
                    : craft === "music"
                      ? "Unsigned"
                      : null,
                  c.agent ? AGENTS[c.agent].label : "No agent",
                  c.series &&
                    `Regular on "${c.series.title}" (${fmtMoney(c.series.pay)}/season)`,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
              {c.awards.length > 0 && (
                <p className="small">🏆 {c.awards.join(", ")}</p>
              )}
            </>
          ) : (
            <p className="muted small">
              {age < 6
                ? "You can start lessons at 6."
                : `Take ${craft === "music" ? "singing lessons" : "acting classes"} or just practice to get started.`}
            </p>
          )}
          <div className="button-wrap">
            <ActionButton
              {...props}
              action={{ type: "sb_lessons", craft }}
              label={label(
                craft === "music" ? "Singing lessons" : "Acting classes",
                age < 6 ? "age 6+" : null,
              )}
              disabled={age < 6 || (age >= 18 && game.money < 2000)}
              title={age >= 18 ? "$2,000" : "Your parents pay"}
            />
            <ActionButton
              {...props}
              action={{ type: "sb_practice", craft }}
              label={label("Practice", age < 6 ? "age 6+" : null)}
              disabled={age < 6}
            />
            {c && (
              <select
                className="select small"
                value={c.agent ?? ""}
                disabled={props.locked || age < 10}
                onChange={(e) =>
                  props.run({
                    type: "sb_agent",
                    craft,
                    tier: (e.target.value || null) as AgentTier | null,
                  })
                }
              >
                <option value="">No agent</option>
                {(Object.keys(AGENTS) as AgentTier[]).map((t) => (
                  <option
                    key={t}
                    value={t}
                    disabled={c.fans < AGENTS[t].minFans}
                  >
                    {AGENTS[t].label} ({AGENTS[t].cut * 100}%)
                    {c.fans < AGENTS[t].minFans
                      ? ` - needs ${count(AGENTS[t].minFans)} fans`
                      : ""}
                  </option>
                ))}
              </select>
            )}
            {c && (
              <ActionButton
                {...props}
                action={{ type: "sb_quit", craft }}
                label="Quit"
              />
            )}
          </div>
        </div>

        {craft === "music" ? (
          <div className="info-card">
            <h4>Make music</h4>
            <div className="button-wrap">
              <select
                className="select small"
                value={c?.genre ?? ""}
                disabled={props.locked || age < 10}
                onChange={(e) =>
                  props.run({
                    type: "sb_genre",
                    genre: e.target.value as Genre,
                  })
                }
              >
                <option value="" disabled>
                  {age < 10 ? "Pick a genre (age 10+)" : "Pick a genre"}
                </option>
                {(Object.keys(GENRES) as Genre[]).map((g) => (
                  <option key={g} value={g}>
                    {GENRES[g]}
                  </option>
                ))}
              </select>
              {c?.label ? (
                <ActionButton
                  {...props}
                  action={{ type: "sb_leave_label" }}
                  label={`Leave ${c.label.name}`}
                />
              ) : (
                <ActionButton
                  {...props}
                  action={{ type: "sb_label" }}
                  label={label(
                    "Send a demo to labels",
                    !c ? "start first" : age < 13 ? "age 13+" : null,
                  )}
                  disabled={!c || age < 13}
                />
              )}
              {(Object.keys(RELEASES) as Release[]).map((k) => {
                const cost = c?.label ? 0 : RELEASES[k].cost;
                const why = !c
                  ? "start first"
                  : age < 12
                    ? "age 12+"
                    : game.money < cost
                      ? `needs ${fmtMoney(cost)}`
                      : null;
                return (
                  <ActionButton
                    key={k}
                    {...props}
                    action={{ type: "sb_release", kind: k }}
                    label={label(
                      `Release ${k === "album" ? "an album" : "a single"}${cost ? ` (${fmtMoney(cost)})` : ""}`,
                      why,
                    )}
                    disabled={!!why}
                  />
                );
              })}
            </div>
            <h4>Perform</h4>
            <div className="button-wrap">
              {(Object.keys(VENUES) as Venue[]).map((v) => {
                const why = !c
                  ? "start first"
                  : age < 14
                    ? "age 14+"
                    : c.fans < VENUES[v].minFans
                      ? `${count(VENUES[v].minFans)} fans`
                      : null;
                return (
                  <ActionButton
                    key={v}
                    {...props}
                    action={{ type: "sb_tour", venue: v }}
                    label={label(VENUES[v].label, why)}
                    disabled={!!why}
                  />
                );
              })}
            </div>
          </div>
        ) : (
          <div className="info-card">
            <h4>Auditions</h4>
            <ul className="job-list">
              {(Object.keys(ROLES) as Role[]).map((r) => {
                const why = auditionProblem(game, r);
                return (
                  <li key={r} className={why ? "locked" : ""}>
                    <div>
                      <strong>{ROLES[r].label}</strong>
                      <span className="muted small">
                        {" "}
                        · about {fmtMoney(ROLES[r].fee)}
                      </span>
                      <div className="muted small">
                        {why ?? `${pct(auditionChance(game, r))} chance`}
                      </div>
                    </div>
                    <ActionButton
                      {...props}
                      action={{ type: "sb_audition", role: r }}
                      label="Audition"
                      disabled={!!why}
                    />
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        <div className="info-card">
          <h4>Credits</h4>
          {!c?.credits.length && <p className="muted small">Nothing yet.</p>}
          {c?.credits
            .slice(-10)
            .reverse()
            .map((x, i) => (
              <p key={i} className="small">
                <strong>{x.title}</strong>{" "}
                <span className="muted">
                  · {x.kind} · age {x.age} · {x.rating}/100
                  {x.note ? ` · ${x.note}` : ""}
                  {x.earned ? ` · ${fmtMoney(x.earned)}` : ""}
                </span>
              </p>
            ))}
        </div>
      </div>
    </>
  );
}

export function SportsPanel(props: PanelProps) {
  const { game } = props;
  const a = game.athlete;
  const age = game.character.age;
  if (!a) {
    return (
      <div className="panel-grid three">
      {age < 23 ? (
        <div className="info-card">
          <h4>You don't play a sport yet</h4>
          <p className="muted small">
            Try out for a team or join a club from the School tab (age 8+). Train
            hard, get a scholarship, and you could go pro.
          </p>
          <div className="button-wrap">
            <button className="btn small" onClick={() => props.goTo?.("school")}>
              Go to School
            </button>
          </div>
        </div>
      ) : (
        <div className="info-card">
          <h4>Sports, from the stands</h4>
          <p className="muted small">
            Your playing days never happened, but you can still own teams, sponsor
            athletes and events, and follow every league below.
          </p>
        </div>
      )}
      <SportsWorld {...props} />
      <SportsMoney {...props} />
      </div>
    );
  }
  const solo = isSolo(a.sport);
  const draftWhy = draftProblem(game);
  return (
    <div className="panel-grid three">
      <div className="info-card">
        <h4>
          {ATH_NAMES[a.sport]}
          {a.stage === "pro"
            ? solo
              ? ` · ranked #${a.rank}`
              : ` · ${a.team}`
            : ""}
        </h4>
        <Meter label="Skill" value={a.skill} />
        <p className="small">
          {
            {
              school: "School team",
              college: a.scholarship
                ? "College team (scholarship)"
                : "College team",
              amateur: "Amateur",
              pro: "Professional",
              retired: "Retired",
            }[a.stage]
          }
          {a.injured ? ` · injured (${a.injured} yr)` : ""}
        </p>
        {a.contract && (
          <p className="small">
            Contract: {fmtMoney(a.contract.salary)}/yr, {a.contract.yearsLeft}{" "}
            yr left
          </p>
        )}
        {a.endorsements > 0 && (
          <p className="small">Sponsors: {fmtMoney(a.endorsements)}/yr</p>
        )}
        {a.lastSeason && (
          <p className="muted small">Last season: {a.lastSeason}</p>
        )}
        <p className="muted small">
          {a.seasons} season{a.seasons === 1 ? "" : "s"} · {a.titles} title
          {a.titles === 1 ? "" : "s"}
          {solo || (!a.drafted && a.stage !== "pro")
            ? ""
            : ` · ${a.allStars} All-Star · ${a.mvps} MVP`}
          {a.record ? ` · ${a.record.wins}-${a.record.losses}` : ""}
          {a.drafted
            ? ` · drafted round ${a.drafted.round}, pick ${a.drafted.pick}`
            : ""}
          {a.hallOfFame ? " · Hall of Fame" : ""}
        </p>
      </div>
      <div className="info-card">
        <h4>Career moves</h4>
        <div className="button-wrap">
          <ActionButton
            {...props}
            action={{ type: "train_sport" }}
            label={a.injured ? "Rehab" : "Train hard"}
            disabled={a.stage === "retired"}
          />
          {!solo && (
            <>
              <ActionButton
                {...props}
                action={{ type: "enter_draft" }}
                label={
                  draftWhy && a.stage !== "pro"
                    ? `Enter the draft (${draftWhy.toLowerCase()})`
                    : `Enter the draft (${pct(draftChance(a))})`
                }
                disabled={!!draftWhy}
              />
              <ActionButton
                {...props}
                action={{ type: "walk_on" }}
                label={
                  draftWhy || age < 18
                    ? "Open tryout (after the draft)"
                    : "Open tryout"
                }
                disabled={!!draftWhy || age < 18}
              />
              <ActionButton
                {...props}
                action={{ type: "free_agency" }}
                label={
                  a.stage === "pro"
                    ? "Test free agency"
                    : "Free agency (pros only)"
                }
                disabled={a.stage !== "pro" || !!a.injured}
              />
            </>
          )}
          {solo && a.stage !== "pro" && a.sport !== "f1" && !(a.sport === "mma" && a.record) && (
            <ActionButton
              {...props}
              action={{ type: "turn_pro" }}
              label={a.skill < 45 ? "Turn pro (skill 45+)" : "Turn pro"}
              disabled={a.skill < 45 || a.stage === "retired"}
            />
          )}
          <ActionButton
            {...props}
            action={{ type: "retire_sport" }}
            label={a.stage === "pro" ? "Retire" : "Quit the team"}
            disabled={a.stage === "retired"}
          />
        </div>
        {!solo &&
          a.stage !== "pro" &&
          a.stage !== "retired" &&
          a.skill >= 55 && (
            <p className="muted small">
              At your skill, a pro contract would pay about{" "}
              {fmtMoney(
                proSalary(a.sport as Parameters<typeof proSalary>[0], a.skill),
              )}{" "}
              a year.
            </p>
          )}
        {a.stage === "retired" && (
          <p className="muted small">
            Want to try a different sport?{" "}
            <button
              className="link-button"
              onClick={() => props.goTo?.("school")}
            >
              Try out from the School tab
            </button>
          </p>
        )}
      </div>
      <ProHistoryCard {...props} />
      <YouthCareerCard {...props} />
      <ProCareer {...props} />
      <div className="info-card">
        <h4>How it works</h4>
        <p className="muted small">
          Young players improve every year and peak in their mid-20s, then
          decline. High school players earn stars and a national ranking, then college offers at 16 and 17. Team sports go
          pro through the draft; tennis, golf, boxing, MMA and chess go pro once you're good
          enough and earn prize money by ranking.
        </p>
      </div>
      <SportsWorld {...props} />
      <SportsMoney {...props} />
    </div>
  );
}

/** Owning teams and sponsoring live in one place, Empire → Lifestyle → Sports teams; this points there. */
function SportsMoney(props: PanelProps) {
  const { game, openLifestyle } = props;
  if (game.character.age < 18) return null;
  const teams = game.sports?.teams.length ?? 0;
  return (
    <div className="info-card span-2">
      <h4>Owning teams and sponsoring</h4>
      <p className="muted small">
        {teams ? `You own ${teams === 1 ? "a team" : `${teams} teams`}. ` : ""}Buying teams, running their front offices and sponsoring athletes and events are under Empire → Lifestyle →
        Sports teams.
      </p>
      <button className="btn small" onClick={() => openLifestyle?.("sports")}>
        Open sports teams
      </button>
    </div>
  );
}
