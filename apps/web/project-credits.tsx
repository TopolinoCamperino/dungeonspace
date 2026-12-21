import sources from "../../sources.lock.json";

export function ProjectCredits() {
  const srd = "https://www.dndbeyond.com/srd";
  const { license, revision } = sources.beta;
  return (
    <footer className="project-credits">
      <details>
        <summary>Fonti e licenze</summary>
        <h3>Regole e dati di gioco</h3>
        <p lang="en">
          This work includes material from the System Reference Document 5.2.1
          (“SRD 5.2.1”) by Wizards of the Coast LLC, available at{" "}
          <a href={srd}>{srd}</a>. The SRD 5.2.1 is licensed under the Creative
          Commons Attribution 4.0 International License, available at{" "}
          <a href={license}>{license}</a>.
        </p>
        <p>
          DungeonSpace seleziona e organizza nomi, dati e regole dello SRD per
          il compendio e le schede personaggio. Le etichette sono tradotte in
          italiano e le tabelle e i testi sono riformattati.
        </p>
        <h3>Indici e riferimenti</h3>
        <p>
          Gli indici usano dati di{" "}
          <a
            href={
              "https://github.com/5etools-mirror-3/5etools-src/tree/" + revision
            }
          >
            5etools
          </a>
          . Per le sottoclassi fuori dallo SRD, nomi, livelli e pagine rimandano
          al{" "}
          <a href="https://www.dndbeyond.com/sources/dnd/phb-2024/character-classes">
            Manuale del Giocatore 2024
          </a>{" "}
          di Wizards of the Coast.
        </p>
      </details>
    </footer>
  );
}
