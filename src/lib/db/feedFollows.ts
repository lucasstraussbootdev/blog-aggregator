import {
  and,
  eq,
} from "drizzle-orm";

import { db } from "./index.js";

import {
  feedFollows,
  feeds,
  users,
} from "../../schema.js";

export async function createFeedFollow(
  userId: string,
  feedId: string,
) {
  const [createdFollow] = await db
    .insert(feedFollows)
    .values({
      userId,
      feedId,
    })
    .returning();

  if (!createdFollow) {
    throw new Error(
      "Failed to create feed follow.",
    );
  }

  const [result] = await db
    .select({
      id: feedFollows.id,
      createdAt: feedFollows.createdAt,
      updatedAt: feedFollows.updatedAt,
      userId: feedFollows.userId,
      feedId: feedFollows.feedId,
      userName: users.name,
      feedName: feeds.name,
    })
    .from(feedFollows)
    .innerJoin(
      users,
      eq(feedFollows.userId, users.id),
    )
    .innerJoin(
      feeds,
      eq(feedFollows.feedId, feeds.id),
    )
    .where(
      eq(
        feedFollows.id,
        createdFollow.id,
      ),
    );

  if (!result) {
    throw new Error(
      "Failed to retrieve feed follow.",
    );
  }

  return result;
}

export async function getFeedFollowsForUser(
  userId: string,
) {
  return await db
    .select({
      id: feedFollows.id,
      createdAt: feedFollows.createdAt,
      updatedAt: feedFollows.updatedAt,
      userId: feedFollows.userId,
      feedId: feedFollows.feedId,
      userName: users.name,
      feedName: feeds.name,
    })
    .from(feedFollows)
    .innerJoin(
      users,
      eq(feedFollows.userId, users.id),
    )
    .innerJoin(
      feeds,
      eq(feedFollows.feedId, feeds.id),
    )
    .where(
      eq(feedFollows.userId, userId),
    );
}

export async function deleteFeedFollow(
  userId: string,
  feedURL: string,
): Promise<void> {
  const [feed] = await db
    .select({
      id: feeds.id,
    })
    .from(feeds)
    .where(
      eq(feeds.url, feedURL),
    );

  if (!feed) {
    throw new Error(
      `Feed with URL ${feedURL} does not exist.`,
    );
  }

  const deletedFollows = await db
    .delete(feedFollows)
    .where(
      and(
        eq(
          feedFollows.userId,
          userId,
        ),
        eq(
          feedFollows.feedId,
          feed.id,
        ),
      ),
    )
    .returning();

  if (deletedFollows.length === 0) {
    throw new Error(
      `You are not following ${feedURL}.`,
    );
  }
}