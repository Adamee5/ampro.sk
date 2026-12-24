/**
 * Project presentations at /projekt/<slug>/ – shared by link or QR code only.
 *
 * PUBLIC DATA: this file is in a public repository. Never put a client's name,
 * parcel numbers, an address or document names here; those belong to the
 * private bucket (see functions/api/projekt.ts).
 */
export interface ProjectState {
  /** Same ids as in public/3d/<slug>/stavy.json and in obsah.json. */
  id: "zamerany" | "buracie" | "navrh" | "realizacia";
  name: string;
  text: string;
}
export interface ClientProject {
  slug: string;
  title: string;
  subtitle: string;
  text: string;
  states: ProjectState[];
}

export const clientProjects: ClientProject[] = [
  {
    slug: "mutnansky-dulov",
    title: "Mútňanský Ďulov",
    subtitle: "Rekonštrukcia a stavebné úpravy rodinného domu",
    text: "Celý projekt na jednom mieste. Prepnite stav stavby a zmení sa 3D model aj výkresy k nemu.",
    states: [
      { id: "zamerany", name: "Zameraný stav", text: "Dom a pozemok tak, ako boli zamerané pred začiatkom projektu." },
      { id: "buracie", name: "Búracie práce", text: "Čo sa odstráni a čo ostáva. Žltou sú búrané konštrukcie, sivou ponechané." },
      { id: "navrh", name: "Navrhovaný stav", text: "Dom po rekonštrukcii, s vjazdom, prípojkami a úpravou pozemku." },
    ],
  },
  {
    slug: "nas-domov",
    title: "Náš domov",
    subtitle: "Novostavba rodinného domu",
    text: "Dom, zimná záhrada, garáž a bazén v jednom 3D modeli. Otočte si ho, otvorte po podlažiach a pozrite sa aj pod zem.",
    states: [{ id: "navrh", name: "Navrhovaný stav", text: "Dom s pozemkom, garážou, bazénom a prípojkami podľa projektu." }],
  },
];
