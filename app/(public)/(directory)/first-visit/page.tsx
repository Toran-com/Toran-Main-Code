import type { Metadata } from "next";
import Link from "next/link";
import { LineIcon, type LineIconName } from "@/components/line-icons";
import { buttonClass, Card } from "@/components/ui";
import type { MessageKey } from "@/lib/i18n";
import { localePath, pageT } from "@/lib/i18n/page";
import { pageMetadata } from "@/lib/site";

// What to expect on a first visit to a mandir: shoes, dress, darshan,
// aarti, prasad, photos and giving. General, since customs differ: each
// mandir's own page has its times, access and the committee's note.

export async function generateMetadata(): Promise<Metadata> {
  const t = pageT();
  return pageMetadata(
    t("firstVisit.title"),
    t("firstVisit.description"),
    localePath("/first-visit"),
  );
}

const SECTIONS: {
  title: MessageKey;
  icon: LineIconName;
  items: MessageKey[];
}[] = [
  {
    title: "firstVisit.arriveTitle",
    icon: "shoes",
    items: ["firstVisit.arrive1", "firstVisit.arrive2", "firstVisit.arrive3"],
  },
  {
    title: "firstVisit.dressTitle",
    icon: "clothes",
    items: ["firstVisit.dress1", "firstVisit.dress2", "firstVisit.dress3"],
  },
  {
    title: "firstVisit.darshanTitle",
    icon: "eye",
    items: [
      "firstVisit.darshan1",
      "firstVisit.darshan2",
      "firstVisit.darshan3",
      "firstVisit.darshan4",
    ],
  },
  {
    title: "firstVisit.aartiTitle",
    icon: "decorations",
    items: ["firstVisit.aarti1", "firstVisit.aarti2"],
  },
  {
    title: "firstVisit.prasadTitle",
    icon: "prasad",
    items: ["firstVisit.prasad1", "firstVisit.prasad2"],
  },
  {
    title: "firstVisit.photosTitle",
    icon: "camera",
    items: ["firstVisit.photos1"],
  },
  {
    title: "firstVisit.givingTitle",
    icon: "heart",
    items: ["firstVisit.giving1"],
  },
  {
    title: "firstVisit.childrenTitle",
    icon: "children",
    items: ["firstVisit.children1"],
  },
  { title: "firstVisit.checkTitle", icon: "pin", items: ["firstVisit.check1"] },
];

export default function FirstVisitPage() {
  const t = pageT();
  return (
    <div className="page-wide flex flex-col gap-6 sm:gap-8">
      {/* A mandir at dawn, then the welcome in words. */}
      <header className="bg-night text-on-night rise -mx-4 grid overflow-hidden sm:mx-0 sm:rounded-3xl md:grid-cols-2">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/art/mandirs/nagara-dawn.svg"
          alt=""
          fetchPriority="high"
          className="h-52 w-full object-cover md:order-2 md:h-full md:min-h-80"
        />
        <div className="flex flex-col justify-center gap-4 px-5 py-6 sm:p-10">
          <h1 className="font-display text-[2.25rem] leading-[1.02] tracking-tight sm:text-6xl">
            {t("firstVisit.title")}
          </h1>
          <p className="text-night-muted text-lg leading-snug">
            {t("firstVisit.intro")}
          </p>
        </div>
      </header>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
        {SECTIONS.map(({ title, icon, items }) => (
          <Card key={title}>
            <section className="flex flex-col gap-3">
              <h2 className="font-display flex items-center gap-3 text-[1.375rem] leading-tight">
                <span className="bg-press/20 grid size-12 shrink-0 place-items-center rounded-2xl">
                  <LineIcon name={icon} className="size-7" />
                </span>
                {t(title)}
              </h2>
              <ul className="flex list-disc flex-col gap-2 pl-5">
                {items.map((item) => (
                  <li key={item}>{t(item)}</li>
                ))}
              </ul>
            </section>
          </Card>
        ))}
      </div>
      <Link
        href={localePath("/mandirs")}
        className={`${buttonClass} text-center no-underline sm:w-auto sm:self-start`}
      >
        {t("firstVisit.findMandir")}
      </Link>
    </div>
  );
}
