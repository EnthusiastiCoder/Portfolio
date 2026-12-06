import Link from "next/link";
import ModeOnly from "@/components/ModeOnly";
import UsageFan from "@/components/projects/UsageFan";
import type { Project } from "@/data/projects";
import { getHeadlineImpact } from "@/data/impact";

/** Red: the measured headline figure; the method shows on hover and on the page. */
function ImpactFigure({ project }: { project: Project }) {
  const metric = getHeadlineImpact(project.slug);
  if (!metric) return null;
  return (
    <dl className="pj-figure" title={metric.method}>
      <dt className="pj-figure-label">{metric.label}</dt>
      <dd className="pj-figure-value">{metric.value}</dd>
    </dl>
  );
}

/** Blue and green: one number a user cares about. */
function UserFigure({ project }: { project: Project }) {
  const { value, label } = project.userFigure;
  return (
    <p className="pj-figure">
      <span className="pj-figure-value">{value}</span>
      <span className="pj-figure-label">{label}</span>
    </p>
  );
}

/**
 * One product in the home grid: the fan of 3 usage shots, then the name, a
 * one-line pitch, its feature pills and one number (red the measured impact,
 * blue and green a user-facing figure; both render and CSS shows one). The
 * name is the link to /projects/<slug>; its ::after stretches over the whole
 * card, so a click anywhere on it opens the page.
 */
export default function ProjectGridCard({ project }: { project: Project }) {
  const headingId = `pj-${project.slug}`;
  return (
    <article data-project-card={project.slug} aria-labelledby={headingId} className="pj-card">
      <UsageFan project={project} />
      <div className="pj-copy">
        <h3 id={headingId} className="pj-name">
          <Link href={`/projects/${project.slug}`} className="pj-link">
            {project.title}
          </Link>
        </h3>
        <p className="pj-pitch">{project.useCase}</p>
        <ul className="pj-tags" aria-label="Headline features">
          {project.features.map((feature) => (
            <li key={feature}>{feature}</li>
          ))}
        </ul>
        <ModeOnly modes={["red"]} className="pj-figure-slot">
          <ImpactFigure project={project} />
        </ModeOnly>
        <ModeOnly modes={["blue", "both"]} className="pj-figure-slot">
          <UserFigure project={project} />
        </ModeOnly>
      </div>
    </article>
  );
}
