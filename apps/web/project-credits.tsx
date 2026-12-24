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
          DungeonSpace seleziona e organizza nomi, dati e regole dello SRD. Le
          etichette sono tradotte in italiano e i testi sono riformattati.
        </p>
        <h3>Manuali e indici</h3>
        <p>
          I dati dei volumi provengono da{" "}
          <a
            href={
              "https://github.com/5etools-mirror-3/5etools-src/tree/" + revision
            }
          >
            5etools
          </a>
          . I contenuti fuori dallo SRD appartengono ai rispettivi titolari e
          non sono coperti da questa licenza.
        </p>
        <h3>Caratteri</h3>
        <p>
          Grenze e Grenze Gotisch, di Omnibus-Type, con licenza{" "}
          <a href="https://openfontlicense.org">SIL Open Font License 1.1</a>.
        </p>
      </details>
    </footer>
  );
}
