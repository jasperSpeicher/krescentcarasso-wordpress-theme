export class Page {
  acf: any;
  slug: string;
  parent: string;
  content: { rendered: any };
  // The REST API returns a rendered object here, not a bare string, which is
  // what every template already reads (page.title.rendered).
  title: { rendered: string };
}
