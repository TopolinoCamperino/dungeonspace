import type { ReactNode } from "react";

/** Parallel engraved strokes, a little uneven like those of a burin. */
export function strokes(
  x: number,
  y: number,
  count: number,
  step: [number, number],
  long: [number, number],
) {
  let path = "";
  for (let i = 0; i < count; i++) {
    const cut = 1 - ((i * 37) % 11) / 26;
    path += `M${(x + i * step[0]).toFixed(1)} ${(y + i * step[1]).toFixed(1)}l${(long[0] * cut).toFixed(1)} ${(long[1] * cut).toFixed(1)}`;
  }
  return path;
}

const drawings: Record<string, ReactNode> = {
  // A hand of character cards.
  schede: (
    <>
      {[0, 1, 2].map((i) => (
        <g key={i} className={"card card-" + i}>
          <path className="body" d="M74 26h72v112H74Z" />
          <path className="line" d="M80 32h60v100H80Z" />
          <path
            className="line"
            d={strokes(82, 128, 14, [4.1, 0], [0, -22 - i * 6])}
          />
          <path
            className="ink"
            d="M92 118c2-18 8-26 12-30c-6-14 0-28 8-32c10 6 14 20 8 32c6 6 12 14 12 30Z"
          />
          <path className="light" d="M104 74q8 8 14 0M96 116c2-14 6-20 10-24" />
          <path className="gold" d="M110 38l4 5l-4 5l-4-5Z" />
        </g>
      ))}
    </>
  ),
  // The compendium: a clasped tome, light between its pages.
  catalogo: (
    <>
      <path className="glow" d="M52 104L168 104L200 20L20 20Z" />
      <path className="body" d="M40 104l20-14h112l12 14v34H40Z" />
      <path className="paper" d="M48 106h134v26H48Z" />
      <path className="line" d="M48 111h134M48 116h134M48 121h134M48 126h134" />
      <path className="body" d="M38 132h148v9H38Z" />
      <g className="lid">
        <path className="body" d="M38 96l18-60h118l12 60v10H38Z" />
        <path className="line" d="M50 92l14-48h102l9 48Z" />
        <path className="line" d={strokes(54, 92, 24, [5, 0], [4, -16])} />
        <path
          className="gold"
          d="M114 50l6 14l15 2l-11 9l4 14l-14-8l-14 8l4-14l-11-9l15-2Z"
        />
        <path className="light" d="M38 97h148" />
      </g>
      <path className="ink" d="M76 100h12v38H76ZM138 100h12v38h-12Z" />
      <path className="gold" d="M78 118h8v6h-8ZM140 118h8v6h-8Z" />
    </>
  ),
  // Two dice.
  chat: (
    <>
      <g className="die die-a">
        <path className="body" d="M82 30l42 22v48L82 124L40 100V52Z" />
        <path
          className="light"
          d="M82 30L58 84h48ZM40 52l18 32L82 124l24-40l18-32M40 100l18-16M124 100l-18-16M40 52l42-22l42 22"
        />
        <path className="line" d={strokes(44, 62, 9, [1.2, 4], [9, 3])} />
        <path className="line" d={strokes(64, 116, 8, [4, -2.6], [3, -18])} />
        <text className="cut" x="82" y="78">
          20
        </text>
      </g>
      <g className="die die-b">
        <path className="body" d="M142 78l36-8l14 32l-12 36l-38 2l-16-32Z" />
        <path className="light" d="M126 108l38-6l14-32M164 102l16 36" />
        <path className="line" d={strokes(168, 100, 7, [3, 5], [12, -6])} />
        <circle className="gold" cx="144" cy="122" r="3.5" />
        <circle className="gold" cx="158" cy="116" r="3.5" />
        <circle className="gold" cx="150" cy="90" r="3.5" />
      </g>
    </>
  ),
  // An open journal and its quill.
  diario: (
    <>
      <path className="body" d="M22 128l14-78q38-14 74 0q38-14 74 0l14 78Z" />
      <path
        className="paper"
        d="M32 120l12-68q34-10 66 4v68q-40-14-78-4ZM188 120L176 52q-34-10-66 4v68q40-14 78-4Z"
      />
      <path
        className="line"
        d="M50 64q26-6 52 2M48 74q26-6 54 2M46 84q26-6 56 2M44 94q26-6 58 2M42 104q26-6 60 2"
      />
      <path className="line" d={strokes(112, 62, 12, [0, 5], [7, -2])} />
      <path
        className="trail"
        pathLength="1"
        d="M122 72q8-9 12 0t12 0t10-3M122 86q8-9 12 0t12 0t12-2t8 0M122 100q8-9 12 0t10 0"
      />
      <g className="quill">
        <path className="body" d="M150 84q8-44 44-74q4 34-28 62Z" />
        <path className="light" d="M146 96Q160 56 192 14" />
        <path className="line" d={strokes(158, 66, 9, [3.6, -5.6], [15, -1])} />
        <path className="gold" d="M143 104l4-12l5 3Z" />
      </g>
    </>
  ),
  // The hourglass of the sessions.
  sessioni: (
    <g className="glass">
      <path className="body" d="M66 18h88v12H66ZM66 138h88v12H66Z" />
      <path
        className="ink"
        d="M76 30h68c0 30-26 38-26 54s26 24 26 54H76c0-30 26-38 26-54S76 60 76 30Z"
      />
      <path
        className="sand"
        d="M84 46h52c-4 18-22 26-26 36c-4-10-22-18-26-36Z"
      />
      <path className="sand" d="M80 138c2-14 16-20 30-24c14 4 28 10 30 24Z" />
      <path className="grain" d="M110 82v36" />
      <path
        className="light"
        d="M76 30c0 30 26 38 26 54s-26 24-26 54M144 30c0 30-26 38-26 54s26 24 26 54M84 38q2 14 10 22M84 130q1-12 7-19"
      />
      <path className="line" d={strokes(70, 21, 18, [4.6, 0], [0, 7])} />
      <path className="line" d={strokes(70, 141, 18, [4.6, 0], [0, 7])} />
      <path className="body" d="M70 30h5v108h-5ZM145 30h5v108h-5Z" />
    </g>
  ),
  // A lantern that shows what the players see.
  vista: (
    <>
      <path className="glow" d="M104 84L6 24V150ZM116 84L214 24V150Z" />
      <path className="light" d="M110 30a17 17 0 1 1 1 0" />
      <path className="body" d="M86 46l24-18l24 18v8H86Z" />
      <path className="ink" d="M90 54h40l8 62H82Z" />
      <path className="flame" d="M110 72q17 20 0 38q-17-18 0-38Z" />
      <path
        className="light"
        d="M90 54l-8 62M130 54l8 62M110 54v12M110 112v4"
      />
      <path className="body" d="M76 116h68v10H76ZM84 126h52v12H84Z" />
      <path className="line" d={strokes(90, 128, 11, [4.2, 0], [0, 9])} />
      <path className="line" d={strokes(94, 49, 9, [4.2, 0], [0, -9])} />
    </>
  ),
  // The pieces of the scenes.
  pedine: (
    <>
      {[
        [58, 12, 0.86],
        [160, 12, 0.86],
        [110, 0, 1.08],
      ].map(([x, y, size], i) => (
        <g key={i} transform={`translate(${x} ${y}) scale(${size})`}>
          <g className={"pawn pawn-" + i}>
            <path
              className="body"
              d="M-30 138q-2-14 12-18q10-28 8-46q-16-2-16-8q4-6 14-7q-10-8-10-20q2-20 22-26q20 6 22 26q0 12-10 20q10 1 14 7q0 6-16 8q-2 18 8 46q14 4 12 18Z"
            />
            <path
              className="line"
              d={
                strokes(10, 80, 9, [1.4, 4.6], [-12, 3]) +
                strokes(6, 22, 7, [2, 4], [-8, 2])
              }
            />
            <path className="light" d="M-18 120q18 6 36 0M-12 62q12 5 24 0" />
            <path
              className={i === 2 ? "gold" : "ink"}
              d="M0 26l5 9l-5 9l-5-9Z"
            />
          </g>
        </g>
      ))}
    </>
  ),
  // The master's private maps.
  mappe: (
    <>
      <g className="sheet-map">
        <path className="paper" d="M34 40h152v88H34Z" />
        <path
          className="line"
          d="M52 56h40v26H52ZM92 68h22M114 52h46v36h-46ZM136 88v18M112 106h50v14h-50ZM66 82v26h46"
        />
        <path className="line" d={strokes(118, 86, 10, [4, 0], [5, -30])} />
        <path className="red" d="M66 94l9 9M75 94l-9 9" />
        <path className="gold" d="M137 62l4 6l-4 6l-4-6Z" />
      </g>
      <g className="roll roll-a">
        <path className="body" d="M22 32h18v104H22Z" />
        <path className="light" d="M31 34v100M22 32q9-8 18 0M22 136q9 8 18 0" />
        <path className="line" d={strokes(34, 40, 16, [0, 6], [6, 0])} />
      </g>
      <g className="roll roll-b">
        <path className="body" d="M180 32h18v104h-18Z" />
        <path
          className="light"
          d="M189 34v100M180 32q9-8 18 0M180 136q9 8 18 0"
        />
        <path className="line" d={strokes(192, 40, 16, [0, 6], [6, 0])} />
      </g>
    </>
  ),
  // The keys of the campaign.
  chiavi: (
    <>
      <circle className="hoop" cx="110" cy="44" r="24" />
      {[-26, 4, 30].map((angle, i) => (
        <g key={angle} transform={`rotate(${angle} 110 44)`}>
          <g className={"key key-" + i}>
            <path
              className="body"
              d="M104 66h12v62h14v8h-8v6h8v8h-26ZM110 50a14 14 0 1 1 0 28a14 14 0 1 1 0-28Z"
            />
            <path className="ink" d="M110 57a7 7 0 1 1 0 14a7 7 0 1 1 0-14Z" />
            <path className="line" d={strokes(112, 82, 12, [0, 5], [4, 0])} />
            <path className="light" d="M106 80v68" />
          </g>
        </g>
      ))}
    </>
  ),
  // A sealed invitation.
  inviti: (
    <>
      <path className="body" d="M34 46h152v92H34Z" />
      <path className="paper letter" d="M46 52h128v60H46Z" />
      <path className="body" d="M34 60l76 46l76-46v78H34Z" />
      <path className="line" d={strokes(40, 134, 22, [3, -2.4], [0, -20])} />
      <path className="light" d="M34 138l58-44M186 138l-58-44" />
      <g className="flap">
        <path className="body" d="M34 46h152l-76 60Z" />
        <path className="line" d={strokes(150, 50, 12, [-5, 4], [-14, 0])} />
        <circle className="wax" cx="110" cy="98" r="17" />
        <path className="light" d="M103 92h14M103 104h14M110 88v20" />
      </g>
    </>
  ),
  // The trial table.
  prova: (
    <>
      <path className="body" d="M20 104l90-40l90 40l-90 42Z" />
      <path className="body" d="M20 104v10l90 42l90-42v-10l-90 42Z" />
      <path
        className="line"
        d="M50 91l90 41M80 77l90 41M50 118l90-41M80 132l90-41"
      />
      <g className="gatehouse">
        <path
          className="body"
          d="M78 98V44h12v8h10v-8h20v8h10v-8h12v54l-32 14Z"
        />
        <path className="ink" d="M98 106V84q12-18 24 0v22l-12 5Z" />
        <path className="gold" d="M108 58h4v10h-4Z" />
        <path className="line" d={strokes(126, 58, 9, [0, 5], [14, 0])} />
      </g>
    </>
  ),
};

/** One of the engraved objects on the campaign desk. */
export function Relic({ name }: { name: string }) {
  return (
    <svg
      className={"relic relic-" + name}
      viewBox="0 0 220 170"
      aria-hidden="true"
      focusable="false"
    >
      <ellipse className="shade" cx="110" cy="146" rx="84" ry="11" />
      {drawings[name]}
    </svg>
  );
}
