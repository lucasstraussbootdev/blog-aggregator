import {
  readConfig,
  setUser,
} from "./config.js";

import {
  createUser,
  deleteAllUsers,
  getUser,
  getUsers,
} from "./lib/db/users.js";

import {
  createFeed,
  getFeedByURL,
  getFeeds,
  getNextFeedToFetch,
  markFeedFetched,
} from "./lib/db/feeds.js";

import {
  createFeedFollow,
  deleteFeedFollow,
  getFeedFollowsForUser,
} from "./lib/db/feedFollows.js";

import {
  createPost,
  getPostsForUser,
} from "./lib/db/posts.js";

import { fetchFeed } from "./rss.js";

import type {
  Feed,
  User,
} from "./schema.js";

type CommandHandler = (
  cmdName: string,
  ...args: string[]
) => Promise<void>;

type UserCommandHandler = (
  cmdName: string,
  user: User,
  ...args: string[]
) => Promise<void>;

type CommandsRegistry = {
  [cmdName: string]: CommandHandler;
};

function printFeed(
  feed: Feed,
  user: User,
): void {
  console.log(`Feed ID: ${feed.id}`);
  console.log(
    `Created At: ${feed.createdAt}`,
  );
  console.log(
    `Updated At: ${feed.updatedAt}`,
  );
  console.log(`Name: ${feed.name}`);
  console.log(`URL: ${feed.url}`);
  console.log(
    `User ID: ${feed.userId}`,
  );
  console.log(
    `User Name: ${user.name}`,
  );
}

function middlewareLoggedIn(
  handler: UserCommandHandler,
): CommandHandler {
  return async (
    cmdName: string,
    ...args: string[]
  ): Promise<void> => {
    const config = readConfig();

    if (!config.currentUserName) {
      throw new Error(
        "No user is currently logged in.",
      );
    }

    const user = await getUser(
      config.currentUserName,
    );

    if (!user) {
      throw new Error(
        `User ${config.currentUserName} does not exist.`,
      );
    }

    await handler(
      cmdName,
      user,
      ...args,
    );
  };
}

function parseDuration(
  durationStr: string,
): number {
  const regex =
    /^(\d+)(ms|s|m|h)$/;

  const match =
    durationStr.match(regex);

  if (!match) {
    throw new Error(
      "Invalid duration. Use a value like 500ms, 1s, 1m, or 1h.",
    );
  }

  const amount = Number.parseInt(
    match[1],
    10,
  );

  const unit = match[2];

  switch (unit) {
    case "ms":
      return amount;

    case "s":
      return amount * 1000;

    case "m":
      return amount * 60 * 1000;

    case "h":
      return (
        amount *
        60 *
        60 *
        1000
      );

    default:
      throw new Error(
        "Invalid duration unit.",
      );
  }
}

function formatDuration(
  milliseconds: number,
): string {
  const hours = Math.floor(
    milliseconds /
      (60 * 60 * 1000),
  );

  const minutes = Math.floor(
    (
      milliseconds %
      (60 * 60 * 1000)
    ) /
      (60 * 1000),
  );

  const seconds = Math.floor(
    (
      milliseconds %
      (60 * 1000)
    ) /
      1000,
  );

  const remainingMilliseconds =
    milliseconds % 1000;

  let result = "";

  if (hours > 0) {
    result += `${hours}h`;
  }

  if (
    minutes > 0 ||
    hours > 0
  ) {
    result += `${minutes}m`;
  }

  if (
    seconds > 0 ||
    minutes > 0 ||
    hours > 0
  ) {
    result += `${seconds}s`;
  }

  if (
    remainingMilliseconds > 0 ||
    result.length === 0
  ) {
    result +=
      `${remainingMilliseconds}ms`;
  }

  return result;
}

function parsePublishedAt(
  publishedAt: string,
): Date | null {
  const timestamp =
    Date.parse(publishedAt);

  if (
    Number.isNaN(timestamp)
  ) {
    console.warn(
      `Could not parse publication date: ${publishedAt}`,
    );

    return null;
  }

  return new Date(timestamp);
}

function handleError(
  error: unknown,
): void {
  if (error instanceof Error) {
    console.error(
      `Error scraping feed: ${error.message}`,
    );
  } else {
    console.error(
      `Error scraping feed: ${String(error)}`,
    );
  }
}

async function scrapeFeeds(): Promise<void> {
  const feed =
    await getNextFeedToFetch();

  if (!feed) {
    console.log(
      "No feeds found. Add a feed before running the aggregator.",
    );

    return;
  }

  console.log(
    `Fetching feed: ${feed.name} (${feed.url})`,
  );

  const rssFeed =
    await fetchFeed(feed.url);

  await markFeedFetched(feed.id);

  let savedPosts = 0;

  for (
    const item of
    rssFeed.channel.item
  ) {
    const post = await createPost({
      title: item.title,
      url: item.link,
      description:
        item.description,
      publishedAt:
        parsePublishedAt(
          item.pubDate,
        ),
      feedId: feed.id,
    });

    if (post) {
      savedPosts++;
      console.log(
        `Saved post: ${post.title}`,
      );
    }
  }

  console.log(
    `Finished ${feed.name}. Saved ${savedPosts} new posts.`,
  );
}

async function handlerLogin(
  cmdName: string,
  ...args: string[]
): Promise<void> {
  if (args.length === 0) {
    throw new Error(
      `Usage: ${cmdName} <username>`,
    );
  }

  const username = args[0];

  const user =
    await getUser(username);

  if (!user) {
    throw new Error(
      `User ${username} does not exist.`,
    );
  }

  setUser(user.name);

  console.log(
    `User has been set to ${user.name}.`,
  );
}

async function handlerRegister(
  cmdName: string,
  ...args: string[]
): Promise<void> {
  if (args.length === 0) {
    throw new Error(
      `Usage: ${cmdName} <username>`,
    );
  }

  const username = args[0];

  const existingUser =
    await getUser(username);

  if (existingUser) {
    throw new Error(
      `User ${username} already exists.`,
    );
  }

  const user =
    await createUser(username);

  if (!user) {
    throw new Error(
      "Failed to create user.",
    );
  }

  setUser(user.name);

  console.log(
    `User ${user.name} was created.`,
  );

  console.log(user);
}

async function handlerReset(
  _cmdName: string,
  ..._args: string[]
): Promise<void> {
  await deleteAllUsers();

  console.log(
    "Database reset successfully.",
  );
}

async function handlerUsers(
  _cmdName: string,
  ..._args: string[]
): Promise<void> {
  const allUsers =
    await getUsers();

  const config =
    readConfig();

  for (const user of allUsers) {
    if (
      user.name ===
      config.currentUserName
    ) {
      console.log(
        `* ${user.name} (current)`,
      );
    } else {
      console.log(
        `* ${user.name}`,
      );
    }
  }
}

async function handlerAgg(
  cmdName: string,
  ...args: string[]
): Promise<void> {
  if (args.length !== 1) {
    throw new Error(
      `Usage: ${cmdName} <time_between_reqs>`,
    );
  }

  const durationString =
    args[0];

  const timeBetweenRequests =
    parseDuration(
      durationString,
    );

  console.log(
    `Collecting feeds every ${formatDuration(timeBetweenRequests)}`,
  );

  scrapeFeeds().catch(
    handleError,
  );

  const interval =
    setInterval(() => {
      scrapeFeeds().catch(
        handleError,
      );
    }, timeBetweenRequests);

  await new Promise<void>(
    (resolve) => {
      process.on(
        "SIGINT",
        () => {
          console.log(
            "Shutting down feed aggregator...",
          );

          clearInterval(
            interval,
          );

          resolve();
        },
      );
    },
  );
}

async function handlerAddFeed(
  cmdName: string,
  user: User,
  ...args: string[]
): Promise<void> {
  if (args.length < 2) {
    throw new Error(
      `Usage: ${cmdName} <name> <url>`,
    );
  }

  const name = args[0];
  const url = args[1];

  const feed =
    await createFeed(
      name,
      url,
      user.id,
    );

  if (!feed) {
    throw new Error(
      "Failed to create feed.",
    );
  }

  printFeed(
    feed,
    user,
  );

  const follow =
    await createFeedFollow(
      user.id,
      feed.id,
    );

  console.log(
    `${follow.userName} is now following ${follow.feedName}.`,
  );
}

async function handlerFeeds(
  _cmdName: string,
  ..._args: string[]
): Promise<void> {
  const allFeeds =
    await getFeeds();

  for (const feed of allFeeds) {
    console.log(
      `* ${feed.name}`,
    );

    console.log(
      `  URL: ${feed.url}`,
    );

    console.log(
      `  Added by: ${feed.userName}`,
    );
  }
}

async function handlerFollow(
  cmdName: string,
  user: User,
  ...args: string[]
): Promise<void> {
  if (args.length === 0) {
    throw new Error(
      `Usage: ${cmdName} <url>`,
    );
  }

  const url = args[0];

  const feed =
    await getFeedByURL(url);

  if (!feed) {
    throw new Error(
      `Feed with URL ${url} does not exist.`,
    );
  }

  const follow =
    await createFeedFollow(
      user.id,
      feed.id,
    );

  console.log(
    `${follow.userName} is now following ${follow.feedName}.`,
  );
}

async function handlerFollowing(
  _cmdName: string,
  user: User,
  ..._args: string[]
): Promise<void> {
  const follows =
    await getFeedFollowsForUser(
      user.id,
    );

  for (const follow of follows) {
    console.log(
      `* ${follow.feedName}`,
    );
  }
}

async function handlerUnfollow(
  cmdName: string,
  user: User,
  ...args: string[]
): Promise<void> {
  if (args.length === 0) {
    throw new Error(
      `Usage: ${cmdName} <url>`,
    );
  }

  const url = args[0];

  await deleteFeedFollow(
    user.id,
    url,
  );

  console.log(
    `${user.name} unfollowed ${url}.`,
  );
}

async function handlerBrowse(
  cmdName: string,
  user: User,
  ...args: string[]
): Promise<void> {
  if (args.length > 1) {
    throw new Error(
      `Usage: ${cmdName} [limit]`,
    );
  }

  let limit = 2;

  if (args.length === 1) {
    const parsedLimit =
      Number.parseInt(
        args[0],
        10,
      );

    if (
      Number.isNaN(parsedLimit) ||
      parsedLimit <= 0 ||
      String(parsedLimit) !== args[0]
    ) {
      throw new Error(
        "Limit must be a positive integer.",
      );
    }

    limit = parsedLimit;
  }

  const posts =
    await getPostsForUser(
      user.id,
      limit,
    );

  if (posts.length === 0) {
    console.log(
      "No posts found.",
    );

    return;
  }

  for (const post of posts) {
    console.log(
      `Title: ${post.title}`,
    );
    console.log(
      `URL: ${post.url}`,
    );
    console.log(
      `Feed: ${post.feedName}`,
    );

    if (post.publishedAt) {
      console.log(
        `Published: ${post.publishedAt.toISOString()}`,
      );
    }

    if (post.description) {
      console.log(
        `Description: ${post.description}`,
      );
    }

    console.log();
  }
}

function registerCommand(
  registry: CommandsRegistry,
  cmdName: string,
  handler: CommandHandler,
): void {
  registry[cmdName] =
    handler;
}

async function runCommand(
  registry: CommandsRegistry,
  cmdName: string,
  ...args: string[]
): Promise<void> {
  const handler =
    registry[cmdName];

  if (!handler) {
    throw new Error(
      `Unknown command: ${cmdName}`,
    );
  }

  await handler(
    cmdName,
    ...args,
  );
}

async function main(): Promise<void> {
  const registry: CommandsRegistry =
    {};

  registerCommand(
    registry,
    "login",
    handlerLogin,
  );

  registerCommand(
    registry,
    "register",
    handlerRegister,
  );

  registerCommand(
    registry,
    "reset",
    handlerReset,
  );

  registerCommand(
    registry,
    "users",
    handlerUsers,
  );

  registerCommand(
    registry,
    "agg",
    handlerAgg,
  );

  registerCommand(
    registry,
    "addfeed",
    middlewareLoggedIn(
      handlerAddFeed,
    ),
  );

  registerCommand(
    registry,
    "feeds",
    handlerFeeds,
  );

  registerCommand(
    registry,
    "follow",
    middlewareLoggedIn(
      handlerFollow,
    ),
  );

  registerCommand(
    registry,
    "following",
    middlewareLoggedIn(
      handlerFollowing,
    ),
  );

  registerCommand(
    registry,
    "unfollow",
    middlewareLoggedIn(
      handlerUnfollow,
    ),
  );

  registerCommand(
    registry,
    "browse",
    middlewareLoggedIn(
      handlerBrowse,
    ),
  );

  const args =
    process.argv.slice(2);

  if (args.length === 0) {
    console.error(
      "Error: not enough arguments provided.",
    );

    process.exit(1);
  }

  const [
    cmdName,
    ...cmdArgs
  ] = args;

  try {
    await runCommand(
      registry,
      cmdName,
      ...cmdArgs,
    );

    process.exit(0);
  } catch (error) {
    if (
      error instanceof Error
    ) {
      console.error(
        error.message,
      );
    } else {
      console.error(
        String(error),
      );
    }

    process.exit(1);
  }
}

main();