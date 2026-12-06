import ProjectGridCard from "@/components/projects/ProjectGridCard";
import SectionHeading from "@/components/SectionHeading";
import SectionWord from "@/components/motion/SectionWord";
import { getTopProjects } from "@/lib/projects";

/**
 * The top 4 products at once, the same in every mode, in one normal section
 * that scrolls like the others: a 2x2 grid on desktops and one column on
 * phones. Each card keeps its fan of 3 usage shots and opens the product's
 * /projects/<slug> page. The other products keep their pages (and their
 * sitemap entries); they just are not on the home grid.
 */
export default function Projects() {
  const products = getTopProjects();
  return (
    <section
      id="projects"
      aria-labelledby="projects-title"
      className="sect sect--projects"
      data-motion="blue"
    >
      <SectionWord align="right">Products</SectionWord>
      <div className="sect-inner">
        <SectionHeading id="projects-title" command="ls ~/products --long" title="Projects" />
        <div data-project-grid="" className="pj-grid">
          {products.map((project) => (
            <ProjectGridCard key={project.slug} project={project} />
          ))}
        </div>
      </div>
    </section>
  );
}
