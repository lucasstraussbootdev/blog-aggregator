import { XMLParser } from "fast-xml-parser";

export type RSSFeed = {
  channel: {
    title: string;
    link: string;
    description: string;
    item: RSSItem[];
  };
};

export type RSSItem = {
  title: string;
  link: string;
  description: string;
  pubDate: string;
};

function isObject(
  value: unknown,
): value is Record<string, unknown> {
  return (
    typeof value === "object" &&
    value !== null
  );
}

function getString(
  object: Record<string, unknown>,
  field: string,
): string | undefined {
  const value = object[field];

  if (typeof value !== "string") {
    return undefined;
  }

  return value;
}

export async function fetchFeed(
  feedURL: string,
): Promise<RSSFeed> {
  const response = await fetch(feedURL, {
    headers: {
      "User-Agent": "gator",
    },
  });

  if (!response.ok) {
    throw new Error(
      `Failed to fetch feed: ${response.status} ${response.statusText}`,
    );
  }

  const xmlData = await response.text();

  const parser = new XMLParser({
    processEntities: false,
  });

  const parsedData: unknown =
    parser.parse(xmlData);

  if (!isObject(parsedData)) {
    throw new Error(
      "Invalid RSS document",
    );
  }

  const rss = parsedData.rss;

  if (!isObject(rss)) {
    throw new Error(
      "RSS field is missing",
    );
  }

  const channel = rss.channel;

  if (!isObject(channel)) {
    throw new Error(
      "RSS channel is missing",
    );
  }

  const title = getString(
    channel,
    "title",
  );
  const link = getString(
    channel,
    "link",
  );
  const description = getString(
    channel,
    "description",
  );

  if (
    title === undefined ||
    link === undefined ||
    description === undefined
  ) {
    throw new Error(
      "RSS channel metadata is missing or invalid",
    );
  }

  let rawItems: unknown[] = [];

  if (channel.item !== undefined) {
    if (Array.isArray(channel.item)) {
      rawItems = channel.item;
    } else if (isObject(channel.item)) {
      rawItems = [channel.item];
    }
  }

  const items: RSSItem[] = [];

  for (const rawItem of rawItems) {
    if (!isObject(rawItem)) {
      continue;
    }

    const itemTitle = getString(
      rawItem,
      "title",
    );
    const itemLink = getString(
      rawItem,
      "link",
    );
    const itemDescription = getString(
      rawItem,
      "description",
    );
    const pubDate = getString(
      rawItem,
      "pubDate",
    );

    if (
      itemTitle === undefined ||
      itemLink === undefined ||
      itemDescription === undefined ||
      pubDate === undefined
    ) {
      continue;
    }

    items.push({
      title: itemTitle,
      link: itemLink,
      description: itemDescription,
      pubDate,
    });
  }

  return {
    channel: {
      title,
      link,
      description,
      item: items,
    },
  };
}
