import { getCollection, render } from 'astro:content';
import { getChapters, type Chapter } from '@/lib/docs';

export interface Section {
  title: string;
  slug: string;
  href: string;
}

export interface ChapterProjects {
  chapter: Chapter;
  projects: (Section & { summary: string; uses: string; icon: string })[];
  challenges: Section[];
}

/** The projects and challenges of every visible chapter that has any, in curriculum order. */
export async function getProjects(): Promise<ChapterProjects[]> {
  const entries = await getCollection('projects');
  const drafts = await getCollection('docs');
  const visible = await getChapters();

  // Drafts are checked too, so a wrong section is found before the chapter is published.
  for (const { id, data } of entries) {
    const [path, anchor] = data.section.split('#');
    const chapter = drafts.find((entry) => entry.id === path);
    const heading = chapter && (await render(chapter)).headings.find(({ slug }) => slug === anchor);
    if (!heading || !sectionTitle(heading.text, 'Project')) {
      throw new Error(`Project "${id}": "${data.section}" is not a project section.`);
    }
  }

  const groups = await Promise.all(
    visible.map(async (chapter) => {
      const { headings } = await render(chapter.entry);
      const find = (kind: 'Project' | 'Challenge') =>
        headings.flatMap(({ text, slug }) => {
          const title = sectionTitle(text, kind);
          return title ? [{ title, slug, href: `${chapter.href}#${slug}` }] : [];
        });

      const projects = find('Project').map(({ title, slug, href }) => {
        const section = `${chapter.entry.id}#${slug}`;
        const match = entries.find(({ data }) => data.section === section);
        if (!match) throw new Error(`"${section}" is missing from src/content/projects/projects.yaml.`);
        const { summary, uses, icon } = match.data;
        return { title, slug, href, summary, uses, icon };
      });
      return { chapter, projects, challenges: find('Challenge') };
    }),
  );
  return groups.filter(({ projects, challenges }) => projects.length + challenges.length > 0);
}

/** "7.12 Project: a student manager" becomes "A student manager". */
function sectionTitle(heading: string, kind: 'Project' | 'Challenge'): string | undefined {
  const title = heading.match(new RegExp(`^[\\d.]+ ${kind}: (.+)$`))?.[1];
  return title && title[0]!.toUpperCase() + title.slice(1);
}
