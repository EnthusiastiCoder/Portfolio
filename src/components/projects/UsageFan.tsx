import Image from "next/image";
import type { CSSProperties } from "react";
import type { Project } from "@/data/projects";

/**
 * A product's 3 usage shots as a hinged fan, always open. The three shots
 * share one box, so they pivot on one shared hinge below them (globals.css
 * sets the transform-origin); each one's --k (-1, 0, 1) sets its angle.
 * Hovering the card spreads the fan a little further; nothing here follows
 * the scroll. The last step (the result) is on top.
 */
export default function UsageFan({ project }: { project: Project }) {
  return (
    <div data-fan="" className="pj-fan">
      {project.usage.map((shot, n) => (
        <figure
          key={shot.src}
          data-fan-card=""
          className="fan-card"
          style={{ "--k": n - 1 } as CSSProperties}
        >
          <Image
            src={shot.src}
            alt={shot.alt}
            width={shot.width}
            height={shot.height}
            sizes="(min-width: 1200px) 400px, (min-width: 768px) 40vw, 70vw"
            loading="lazy"
          />
          <figcaption className="fan-step">
            {String(n + 1).padStart(2, "0")} {shot.step}
          </figcaption>
        </figure>
      ))}
    </div>
  );
}
