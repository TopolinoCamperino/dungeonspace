import type { PointerEvent, ReactNode } from "react";
import { stats } from "../../packages/domain/sheet";
import { strokes } from "./relics";
import "./figure.css";

/** What each class holds. The hand is at 0 0 and the ground at y 128. */
const tools: [RegExp, string, ReactNode][] = [
  [
    /guerriero|fighter|paladin/i,
    "sword",
    <>
      <path className="steel" d="M-6-4L-5-150L0-166L5-150L6-4Z" />
      <path className="cut" d="M0-6V-150" />
      <path className="brass" d="M-28-6H28L22 4H-22Z" />
      <path className="wood" d="M-4 4h8v26h-8Z" />
      <circle className="brass" cy="36" r="7" />
    </>,
  ],
  [
    /barbar/i,
    "axe",
    <>
      <path className="wood" d="M-4-140h8V128h-8Z" />
      <path
        className="steel"
        d="M4-136Q48-150 54-112Q50-76 4-90ZM-4-136Q-48-150-54-112Q-50-76-4-90Z"
      />
      <path
        className="cut"
        d={
          strokes(44, -132, 8, [0, 5], [-16, 0]) +
          strokes(-44, -132, 8, [0, 5], [16, 0])
        }
      />
    </>,
  ],
  [
    /bard/i,
    "lute",
    <g transform="rotate(24)">
      <path className="wood" d="M-5-96h10V-10h-10ZM-9-112h18v18H-9Z" />
      <path
        className="wood"
        d="M0-22C34-20 40 26 24 46Q0 64-24 46C-40 26-34-20 0-22Z"
      />
      <circle className="ink" cy="10" r="9" />
      <path className="brass-line" d="M-3-108V44M0-108V44M3-108V44" />
    </g>,
  ],
  [
    /chieric|cleric/i,
    "mace",
    <>
      <path className="wood" d="M-4-96h8V34h-8Z" />
      <path
        className="steel"
        d="M0-142L10-134L26-132L20-116L26-100L10-98L0-90L-10-98L-26-100L-20-116L-26-132L-10-134Z"
      />
      <path className="brass" d="M0-130L6-116L0-102L-6-116Z" />
    </>,
  ],
  [
    /druid/i,
    "branch",
    <>
      <path
        className="wood"
        d="M-5 128Q-9 20-4-60Q-8-110-26-130L-20-136Q-2-118 2-96Q6-130 22-150L28-144Q12-120 8-70Q4 20 5 128Z"
      />
      <path
        className="leaf-shape"
        d="M-24-134q-22-4-26-24q22 0 26 24ZM24-148q2-22 22-28q2 22-22 28ZM6-92q20-14 34 0q-18 14-34 0Z"
      />
    </>,
  ],
  [
    /monac|monk/i,
    "staff",
    <>
      <path className="wood" d="M-4-170h8V128h-8Z" />
      <path
        className="brass"
        d="M-6-172h12v14h-12ZM-6-30h12v6h-12ZM-6-18h12v6h-12Z"
      />
    </>,
  ],
  [
    /ranger/i,
    "bow",
    <>
      <path className="cut light-line" d="M-6-150V120" />
      <path
        className="wood"
        d="M-8-152Q40-96 26-14Q40 66-8 122L-2 124Q52 66 36-14Q52-96-2-154Z"
      />
      <path className="brass-line" d="M-30-12H64M58-18l8 6l-8 6" />
    </>,
  ],
  [
    /ladro|rogue/i,
    "dagger",
    <>
      <path className="steel" d="M-6 4L-4 78L0 90L4 78L6 4Z" />
      <path className="cut" d="M0 8V76" />
      <path className="brass" d="M-16-4H16V4H-16Z" />
      <path className="wood" d="M-4-26h8v22h-8Z" />
    </>,
  ],
  [
    /stregon|sorcer/i,
    "flame",
    <g className="burning">
      <circle className="halo" cy="-34" r="40" />
      <path
        className="fire"
        d="M0-88C22-60 26-46 18-26C10-8-10-8-18-26C-24-42-8-54 0-88Z"
      />
      <path
        className="fire core"
        d="M0-56C10-42 10-34 6-26Q0-18-6-26C-10-34-6-44 0-56Z"
      />
    </g>,
  ],
  [
    /warlock/i,
    "pact",
    <>
      <path className="wood" d="M-26-34L4-42L34-34V10L4 2L-26 10Z" />
      <path className="paper" d="M-22-30L4-37V-2L-22 5ZM30-30L4-37V-2L30 5Z" />
      <path className="cut" d={strokes(-17, -26, 5, [0, 6], [15, -4])} />
      <g className="burning">
        <circle className="halo" cx="4" cy="-74" r="32" />
        <path className="brass-line" d="M4-94L24-62H-16ZM4-54L-16-84H24Z" />
      </g>
    </>,
  ],
  [
    /artefic|artific/i,
    "hammer",
    <>
      <path className="wood" d="M-4-76h8V34h-8Z" />
      <path className="steel" d="M-30-104h46l12 12v14H-30Z" />
      <path className="brass" d="M-10-104h12v26h-12Z" />
      <path className="cut" d={strokes(-26, -82, 5, [3, 0], [0, -18])} />
    </>,
  ],
  [
    /mago|wizard/i,
    "crystal",
    <>
      <path className="wood" d="M-4-120h8V128h-8Z" />
      <path
        className="wood"
        d="M-4-116Q-30-132-20-158L-14-154Q-18-134 0-126Q18-134 14-154L20-158Q30-132 4-116Z"
      />
      <g className="burning">
        <circle className="halo" cy="-152" r="36" />
        <path className="fire" d="M0-180L13-154L0-134L-13-154Z" />
        <path className="cut" d="M0-180V-134M-13-154H13" />
      </g>
    </>,
  ],
];

const kin = (name: string) =>
  /elf|drow/i.test(name)
    ? "elf"
    : /nano|dwarf|duergar/i.test(name)
      ? "dwarf"
      : /gnom/i.test(name)
        ? "gnome"
        : /halfling/i.test(name)
          ? "halfling"
          : /tiefling/i.test(name)
            ? "tiefling"
            : /dragon/i.test(name)
              ? "dragon"
              : /orc|orco/i.test(name)
                ? "orc"
                : /goliath/i.test(name)
                  ? "goliath"
                  : /aasimar/i.test(name)
                    ? "aasimar"
                    : name
                      ? "human"
                      : "";
const heights: Record<string, number> = {
  dwarf: 0.84,
  gnome: 0.76,
  halfling: 0.76,
  goliath: 1.08,
  orc: 1.03,
  dragon: 1.04,
};

const features: Record<string, ReactNode> = {
  elf: (
    <path
      className="skin"
      d="M112 150L78 124L114 168ZM188 150L222 124L186 168Z"
    />
  ),
  tiefling: (
    <path
      className="horn"
      d="M122 124Q96 104 92 66Q112 84 134 108ZM178 124Q204 104 208 66Q188 84 166 108Z"
    />
  ),
  dragon: (
    <path
      className="horn"
      d="M126 116L104 72L138 104ZM174 116L196 72L162 104ZM142 104L150 74L158 104ZM128 188L150 206L172 188L160 214H140Z"
    />
  ),
  dwarf: (
    <>
      <path
        className="beard"
        d="M128 176Q116 230 134 262Q150 290 166 262Q184 230 172 176Q150 196 128 176Z"
      />
      <path
        className="cut"
        d={
          strokes(130, 192, 8, [2, 4], [5, 34]) +
          strokes(154, 200, 6, [3, 0], [-3, 58])
        }
      />
      <path className="brass" d="M144 262h12v8h-12Z" />
    </>
  ),
  orc: (
    <path
      className="tusk"
      d="M137 184Q134 170 139 166Q144 174 143 184ZM163 184Q166 170 161 166Q156 174 157 184Z"
    />
  ),
  goliath: (
    <path
      className="cut light-line"
      d="M134 160l10 8l-10 8M166 160l-10 8l10 8"
    />
  ),
  aasimar: <ellipse className="nimbus" cx="150" cy="92" rx="42" ry="11" />,
  gnome: (
    <path
      className="hat"
      d="M112 138Q140 96 174 38Q176 92 188 138Q150 122 112 138Z"
    />
  ),
};

/** The adventurer in the niche: grows with the choices made on the sheet. */
export function Figure({
  fields,
  names,
}: {
  fields: Record<string, string>;
  names?: { class?: string; race?: string };
}) {
  const role = names?.class || fields.Classe || "",
    race = kin(names?.race || fields.Specie || "");
  const tool = tools.find(([match]) => match.test(role));
  const shield =
    /paladin|chieric|cleric/i.test(role) ||
    (!!fields.Scudo && !/^(no|0|nessuno)/i.test(fields.Scudo));
  const plated =
    /guerriero|fighter|paladin/i.test(role) || Number(fields.CA) >= 16;
  const size = (heights[race] ?? 1) * (fields.Taglia === "Piccola" ? 0.9 : 1);
  const best = Math.max(...stats.map((name) => Number(fields[name]) || 0));
  function lean(event: PointerEvent<SVGSVGElement>) {
    const box = event.currentTarget.getBoundingClientRect();
    event.currentTarget.style.setProperty(
      "--fx",
      (((event.clientX - box.left) / box.width) * 2 - 1).toFixed(2),
    );
  }
  return (
    <svg
      className="figure"
      viewBox="0 0 300 470"
      aria-hidden="true"
      focusable="false"
      onPointerMove={lean}
      onPointerLeave={(event) =>
        event.currentTarget.style.setProperty("--fx", "0")
      }
    >
      <defs>
        <radialGradient id="niche-light" cy=".36">
          <stop stopColor="#4a3c5e" />
          <stop offset="1" stopColor="#0b0812" />
        </radialGradient>
        <linearGradient id="cloak" x2="1">
          <stop stopColor="#171120" />
          <stop offset=".4" stopColor="#3a2f49" />
          <stop offset="1" stopColor="#1b1524" />
        </linearGradient>
      </defs>
      <path className="niche" d="M16 440V176Q26 66 150 8Q274 66 284 176V440Z" />
      <path
        className="cut"
        d={
          strokes(22, 436, 26, [0, -10], [22, -4]) +
          strokes(278, 436, 26, [0, -10], [-22, -4])
        }
      />
      {/* One petal for each score: the rose window behind the head. */}
      <g className="rose">
        <circle r="106" />
        <circle r="52" />
        {stats.map((name, i) => {
          const score = Math.min(20, Math.max(1, Number(fields[name]) || 1));
          return (
            <g key={name} transform={`rotate(${i * 60})`}>
              <path
                className={score === best && best > 10 ? "petal best" : "petal"}
                d="M0 0Q-19-26 0-60Q19-26 0 0Z"
                style={{
                  transform: `translateY(-46px) scaleY(${score / 20})`,
                }}
              />
              <text y="-110" transform={`rotate(${-i * 60} 0 -114)`}>
                {name.slice(0, 3)}
              </text>
            </g>
          );
        })}
      </g>
      <g
        className="stature"
        style={{ transform: `translate(150px, 420px) scale(${size})` }}
      >
        <g className="lean">
          <g transform="translate(-150 -420)">
            <ellipse className="ground" cx="150" cy="420" rx="104" ry="13" />
            <g key={"back " + race} className="arrive">
              {race !== "dwarf" && race !== "orc" && features[race]}
            </g>
            <g className="breath">
              <path
                className="cloak"
                d="M120 190Q90 202 82 240L58 410Q100 424 150 424Q200 424 242 410L218 240Q210 202 180 190Q150 214 120 190Z"
              />
              <path
                className="cut"
                d={
                  strokes(78, 300, 14, [-1, 7.6], [22, -34]) +
                  strokes(222, 300, 14, [1, 7.6], [-22, -34]) +
                  "M104 218L88 414M196 218L212 414M118 214L112 418M182 214L188 418"
                }
              />
              <path
                className="ink"
                d="M136 206L120 420H180L164 206Q150 214 136 206Z"
              />
              <path
                className="cut light-line"
                d="M136 206L120 420M164 206L180 420"
              />
              {plated ? (
                <g key="plate" className="arrive">
                  <path
                    className="steel"
                    d="M134 212Q150 222 166 212L176 296Q150 310 124 296ZM84 244Q82 206 122 198L128 228Q104 232 98 258ZM216 244Q218 206 178 198L172 228Q196 232 202 258Z"
                  />
                  <path
                    className="cut"
                    d={
                      "M150 218V302M129 262Q150 272 171 262" +
                      strokes(156, 228, 10, [1, 6], [14, -2]) +
                      strokes(190, 208, 6, [4, 5], [6, 12])
                    }
                  />
                </g>
              ) : (
                <path
                  className="cut"
                  d={strokes(130, 250, 22, [0, 7], [38, 3])}
                />
              )}
              <path className="wood" d="M124 302H176V314H124Z" />
              <path className="brass" d="M143 299h14v18h-14Z" />
              <path
                className="hood"
                d="M150 100Q110 106 106 160Q104 190 120 202Q150 222 180 202Q196 190 194 160Q190 106 150 100Z"
              />
              <path
                className="cut"
                d={
                  strokes(112, 142, 9, [0, 6], [14, -5]) +
                  strokes(188, 142, 9, [0, 6], [-14, -5]) +
                  "M150 102Q144 112 146 124M130 110Q124 124 124 138M170 110Q176 124 176 138"
                }
              />
              <path
                className="ink"
                d="M150 122Q128 128 127 158Q129 186 150 192Q171 186 173 158Q172 128 150 122Z"
              />
              <g key={"front " + race} className="arrive">
                {(race === "dwarf" || race === "orc") && features[race]}
              </g>
              <path className="brass" d="M150 206l8 9l-8 9l-8-9Z" />
              <path
                className="cloak"
                d="M96 226Q70 256 72 292L92 298Q100 264 116 244ZM204 226Q230 256 228 292L208 298Q200 264 184 244Z"
              />
              <path
                className="skin"
                d="M72 288h20v16q-10 8-20 0ZM208 288h20v16q-10 8-20 0Z"
              />
            </g>
            {shield && (
              <g key="shield" className="arrive" transform="translate(222 312)">
                <path
                  className="steel"
                  d="M-34-44Q0-58 34-44Q38 14 0 48Q-38 14-34-44Z"
                />
                <path
                  className="cut"
                  d={strokes(4, -42, 11, [2.4, 3], [0, 48])}
                />
                <path className="brass" d="M0-34L9-8L0 24L-9-8Z" />
              </g>
            )}
            {tool && (
              <g
                key={tool[1]}
                className="arrive tool"
                transform="translate(82 296)"
              >
                {tool[2]}
              </g>
            )}
          </g>
        </g>
      </g>
      <path className="plinth" d="M8 436H292V466H8Z" />
      <text className="name" x="150" y="458">
        {(fields.Nome || role || "Senza nome").slice(0, 26)}
      </text>
    </svg>
  );
}
