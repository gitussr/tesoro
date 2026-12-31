/** Components available in every MDX file without an import. */
import Pre from '@/components/code/Pre.astro';
import Chart from '@/components/diagrams/Chart.astro';
import Diagram from '@/components/diagrams/Diagram.astro';
import Callout from './Callout.astro';
import Heading from './Heading.astro';
import KeyIdea from './KeyIdea.astro';
import Question from './Question.astro';

export const chapterComponents = { pre: Pre, h2: Heading, Callout, Chart, Diagram, KeyIdea, Question };
