import { Check, ImageIcon, Minus, Search, Users } from "lucide-react";

/**
 * The product in one picture: a hiring team asks for someone in plain words; a professional's page answers with
 * evidence, each tick pointing at where on the page it is shown, and what is not shown said plainly. Everyone here is
 * made up (the demo's Tolu Bankole), and the project has no photo, so it shows the same empty frame a real one would.
 *
 * Decorative for screen readers: the surrounding copy says the same thing in words.
 */
export function MatchVisual({ play = true }: { play?: boolean }) {
  return (
    <div className={play ? "ds-match ds-play" : "ds-match"} aria-hidden="true">
      <span className="ds-thread" />
      <div className="ds-card ds-ask">
        <span className="ds-ask-who">
          <Users size={15} strokeWidth={2} /> A hiring team asks
        </span>
        <div className="ds-ask-q">
          <Search size={17} strokeWidth={2} />
          <span className="ds-ask-text">Backend engineer in Lagos with payments experience</span>
        </div>
        <ul className="ds-chips">
          <li className="ds-chip">Node.js</li>
          <li className="ds-chip">Payments</li>
          <li className="ds-chip">Lagos</li>
        </ul>
      </div>

      <div className="ds-card ds-person">
        <div className="ds-person-head">
          <span className="ds-avatar">TB</span>
          <div>
            <b>Tolu Bankole</b>
            <span>Backend engineer, payments</span>
          </div>
          <span className="ds-person-link">dosinex.com/tolu</span>
        </div>
        <div className="ds-project">
          <span className="ds-project-media">
            <span className="sp-frame">
              <ImageIcon className="sp-frame-glyph" strokeWidth={1.5} />
            </span>
          </span>
          <div>
            <b>Collections API</b>
            <span>Lead developer, 2023 to 2024</span>
          </div>
        </div>
        <ul className="ds-evidence">
          <li>
            <Check size={15} strokeWidth={2.5} />
            <span>
              <b>Node.js</b> listed as a key skill
            </span>
          </li>
          <li>
            <Check size={15} strokeWidth={2.5} />
            <span>
              <b>Payments</b> in the work on Collections API
            </span>
          </li>
          <li>
            <Check size={15} strokeWidth={2.5} />
            <span>
              <b>Lagos</b> based there
            </span>
          </li>
          <li className="is-missing">
            <Minus size={15} strokeWidth={2.5} />
            <span>
              <b>Kubernetes</b> not shown on the page
            </span>
          </li>
        </ul>
      </div>
    </div>
  );
}
