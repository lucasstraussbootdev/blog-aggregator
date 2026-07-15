import {
  desc,
  eq,
} from "drizzle-orm";

import { db } from "./index.js";

import {
  feedFollows,
  feeds,
  posts,
} from "../../schema.js";

type CreatePostParams = {
  title: string;
  url: string;
  description?: string | null;
  publishedAt?: Date | null;
  feedId: string;
};

export async function createPost(
  params: CreatePostParams,
) {
  const [post] = await db
    .insert(posts)
    .values({
      title: params.title,
      url: params.url,
      description:
        params.description ?? null,
      publishedAt:
        params.publishedAt ?? null,
      feedId: params.feedId,
    })
    .onConflictDoNothing({
      target: posts.url,
    })
    .returning();

  return post;
}

export async function getPostsForUser(
  userId: string,
  limit: number,
) {
  return await db
    .select({
      id: posts.id,
      createdAt: posts.createdAt,
      updatedAt: posts.updatedAt,
      title: posts.title,
      url: posts.url,
      description: posts.description,
      publishedAt: posts.publishedAt,
      feedId: posts.feedId,
      feedName: feeds.name,
    })
    .from(posts)
    .innerJoin(
      feeds,
      eq(posts.feedId, feeds.id),
    )
    .innerJoin(
      feedFollows,
      eq(
        feedFollows.feedId,
        feeds.id,
      ),
    )
    .where(
      eq(
        feedFollows.userId,
        userId,
      ),
    )
    .orderBy(
      desc(posts.publishedAt),
      desc(posts.createdAt),
    )
    .limit(limit);
}