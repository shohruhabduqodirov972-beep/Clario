import {
  users,
  videos,
  channels,
  discussions,
  comments,
  likes,
  views,
  categories,
  subscriptions,
  type User,
  type UpsertUser,
  type Video,
  type InsertVideo,
  type Channel,
  type InsertChannel,
  type Discussion,
  type InsertDiscussion,
  type Comment,
  type InsertComment,
  type Like,
  type InsertLike,
  type Category,
  type InsertCategory,
  type Subscription,
  type InsertSubscription,
  type VideoWithUser,
  type ChannelWithUser,
  type DiscussionWithUser,
  type CommentWithUser,
} from "@shared/schema";
import { db } from "./db";
import { eq, and, desc, sql } from "drizzle-orm";

export interface IStorage {
  // User operations (required for Replit Auth)
  getUser(id: string): Promise<User | undefined>;
  upsertUser(user: UpsertUser): Promise<User>;
  updateUser(id: string, data: Partial<User>): Promise<User | undefined>;

  // Video operations
  getVideos(options?: { isShort?: boolean; categoryId?: string; userId?: string }): Promise<VideoWithUser[]>;
  getVideo(id: string): Promise<VideoWithUser | undefined>;
  createVideo(video: InsertVideo): Promise<Video>;
  updateVideo(id: string, data: Partial<Video>): Promise<Video | undefined>;
  deleteVideo(id: string): Promise<void>;
  incrementVideoViews(userId: string, videoId: string): Promise<void>;

  // Channel operations
  getChannels(categoryId?: string): Promise<ChannelWithUser[]>;
  getChannel(id: string): Promise<ChannelWithUser | undefined>;
  getChannelsByUser(userId: string): Promise<ChannelWithUser[]>;
  createChannel(channel: InsertChannel): Promise<Channel>;
  updateChannel(id: string, data: Partial<Channel>): Promise<Channel | undefined>;
  deleteChannel(id: string): Promise<void>;

  // Discussion operations
  getDiscussions(categoryId?: string): Promise<DiscussionWithUser[]>;
  getDiscussion(id: string): Promise<DiscussionWithUser | undefined>;
  getDiscussionsByUser(userId: string): Promise<DiscussionWithUser[]>;
  createDiscussion(discussion: InsertDiscussion): Promise<Discussion>;
  deleteDiscussion(id: string): Promise<void>;
  incrementDiscussionViews(userId: string, discussionId: string): Promise<void>;

  // Comment operations
  getComment(id: string): Promise<Comment | undefined>;
  getCommentsByVideo(videoId: string): Promise<CommentWithUser[]>;
  getCommentsByDiscussion(discussionId: string): Promise<CommentWithUser[]>;
  createComment(comment: InsertComment): Promise<Comment>;
  deleteComment(id: string): Promise<void>;

  // Like operations
  toggleLike(userId: string, targetId: string, type: 'video' | 'comment' | 'discussion'): Promise<boolean>;
  getLikeCount(targetId: string, type: 'video' | 'comment' | 'discussion'): Promise<number>;
  isLiked(userId: string, targetId: string, type: 'video' | 'comment' | 'discussion'): Promise<boolean>;

  // Category operations
  getCategories(): Promise<Category[]>;
  createCategory(category: InsertCategory): Promise<Category>;

  // Subscription operations
  toggleSubscription(userId: string, channelId: string): Promise<boolean>;
  isSubscribed(userId: string, channelId: string): Promise<boolean>;

  // Search operations
  searchUsers(query: string): Promise<User[]>;
}

export class DatabaseStorage implements IStorage {
  // User operations
  async getUser(id: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.id, id));
    return user;
  }

  async upsertUser(userData: UpsertUser): Promise<User> {
    const [user] = await db
      .insert(users)
      .values(userData)
      .onConflictDoUpdate({
        target: users.id,
        set: {
          ...userData,
          updatedAt: new Date(),
        },
      })
      .returning();
    return user;
  }

  async updateUser(id: string, data: Partial<User>): Promise<User | undefined> {
    const [user] = await db
      .update(users)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(users.id, id))
      .returning();
    return user;
  }

  // Video operations
  async getVideos(options?: { isShort?: boolean; categoryId?: string; userId?: string }): Promise<VideoWithUser[]> {
    let conditions = [];
    
    if (options?.isShort !== undefined) {
      conditions.push(eq(videos.isShort, options.isShort));
    }
    if (options?.categoryId && options.categoryId !== 'all') {
      conditions.push(eq(videos.categoryId, options.categoryId));
    }
    if (options?.userId) {
      conditions.push(eq(videos.userId, options.userId));
    }

    const whereCondition = conditions.length > 0 ? and(...conditions) : undefined;

    const results = await db
      .select({
        id: videos.id,
        title: videos.title,
        description: videos.description,
        videoUrl: videos.videoUrl,
        thumbnailUrl: videos.thumbnailUrl,
        duration: videos.duration,
        isShort: videos.isShort,
        userId: videos.userId,
        channelId: videos.channelId,
        categoryId: videos.categoryId,
        viewCount: videos.viewCount,
        createdAt: videos.createdAt,
        updatedAt: videos.updatedAt,
        user: users,
        category: categories,
      })
      .from(videos)
      .leftJoin(users, eq(videos.userId, users.id))
      .leftJoin(categories, eq(videos.categoryId, categories.id))
      .where(whereCondition)
      .orderBy(desc(videos.createdAt));
    
    return results.map((r) => ({
      id: r.id,
      title: r.title,
      description: r.description,
      videoUrl: r.videoUrl,
      thumbnailUrl: r.thumbnailUrl,
      duration: r.duration,
      isShort: r.isShort,
      userId: r.userId,
      channelId: r.channelId,
      categoryId: r.categoryId,
      viewCount: r.viewCount,
      createdAt: r.createdAt,
      updatedAt: r.updatedAt,
      user: r.user!,
      category: r.category,
    }));
  }

  async getVideo(id: string): Promise<VideoWithUser | undefined> {
    const [result] = await db
      .select({
        id: videos.id,
        title: videos.title,
        description: videos.description,
        videoUrl: videos.videoUrl,
        thumbnailUrl: videos.thumbnailUrl,
        duration: videos.duration,
        isShort: videos.isShort,
        userId: videos.userId,
        channelId: videos.channelId,
        categoryId: videos.categoryId,
        viewCount: videos.viewCount,
        createdAt: videos.createdAt,
        updatedAt: videos.updatedAt,
        user: users,
        category: categories,
      })
      .from(videos)
      .leftJoin(users, eq(videos.userId, users.id))
      .leftJoin(categories, eq(videos.categoryId, categories.id))
      .where(eq(videos.id, id));

    if (!result) return undefined;

    return {
      id: result.id,
      title: result.title,
      description: result.description,
      videoUrl: result.videoUrl,
      thumbnailUrl: result.thumbnailUrl,
      duration: result.duration,
      isShort: result.isShort,
      userId: result.userId,
      channelId: result.channelId,
      categoryId: result.categoryId,
      viewCount: result.viewCount,
      createdAt: result.createdAt,
      updatedAt: result.updatedAt,
      user: result.user!,
      category: result.category,
    };
  }

  async createVideo(video: InsertVideo): Promise<Video> {
    const [newVideo] = await db.insert(videos).values(video).returning();
    return newVideo;
  }

  async updateVideo(id: string, data: Partial<Video>): Promise<Video | undefined> {
    const [video] = await db
      .update(videos)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(videos.id, id))
      .returning();
    return video;
  }

  async deleteVideo(id: string): Promise<void> {
    // Step 1: Delete likes on comments first (foreign key constraint)
    const videoComments = await db
      .select({ id: comments.id })
      .from(comments)
      .where(eq(comments.videoId, id));
    
    for (const comment of videoComments) {
      await db.delete(likes).where(eq(likes.commentId, comment.id));
    }
    
    // Step 2: Delete comments on the video
    await db.delete(comments).where(eq(comments.videoId, id));
    
    // Step 3: Delete likes on the video
    await db.delete(likes).where(eq(likes.videoId, id));
    
    // Step 4: Delete views on the video
    await db.delete(views).where(eq(views.videoId, id));
    
    // Step 5: Delete the video itself
    await db.delete(videos).where(eq(videos.id, id));
  }

  async incrementVideoViews(userId: string, videoId: string): Promise<void> {
    const existingView = await db
      .select()
      .from(views)
      .where(and(eq(views.userId, userId), eq(views.videoId, videoId)))
      .limit(1);

    if (existingView.length === 0) {
      await db.insert(views).values({ userId, videoId });
      await db
        .update(videos)
        .set({ viewCount: sql`${videos.viewCount} + 1` })
        .where(eq(videos.id, videoId));
    }
  }

  // Channel operations
  async getChannels(categoryId?: string): Promise<ChannelWithUser[]> {
    let whereCondition;
    if (categoryId && categoryId !== 'all') {
      whereCondition = eq(channels.categoryId, categoryId);
    }

    const results = await db
      .select({
        id: channels.id,
        name: channels.name,
        description: channels.description,
        bannerUrl: channels.bannerUrl,
        userId: channels.userId,
        categoryId: channels.categoryId,
        subscriberCount: channels.subscriberCount,
        createdAt: channels.createdAt,
        updatedAt: channels.updatedAt,
        user: users,
        category: categories,
      })
      .from(channels)
      .leftJoin(users, eq(channels.userId, users.id))
      .leftJoin(categories, eq(channels.categoryId, categories.id))
      .where(whereCondition)
      .orderBy(desc(channels.createdAt));

    return results.map((r) => ({
      id: r.id,
      name: r.name,
      description: r.description,
      bannerUrl: r.bannerUrl,
      userId: r.userId,
      categoryId: r.categoryId || undefined,
      subscriberCount: r.subscriberCount,
      createdAt: r.createdAt,
      updatedAt: r.updatedAt,
      user: r.user!,
      category: r.category || undefined,
    }));
  }

  async getChannel(id: string): Promise<ChannelWithUser | undefined> {
    const [result] = await db
      .select({
        id: channels.id,
        name: channels.name,
        description: channels.description,
        bannerUrl: channels.bannerUrl,
        userId: channels.userId,
        categoryId: channels.categoryId,
        subscriberCount: channels.subscriberCount,
        createdAt: channels.createdAt,
        updatedAt: channels.updatedAt,
        user: users,
        category: categories,
      })
      .from(channels)
      .leftJoin(users, eq(channels.userId, users.id))
      .leftJoin(categories, eq(channels.categoryId, categories.id))
      .where(eq(channels.id, id));

    if (!result) return undefined;

    return {
      id: result.id,
      name: result.name,
      description: result.description,
      bannerUrl: result.bannerUrl,
      userId: result.userId,
      categoryId: result.categoryId || undefined,
      subscriberCount: result.subscriberCount,
      createdAt: result.createdAt,
      updatedAt: result.updatedAt,
      user: result.user!,
      category: result.category || undefined,
    };
  }

  async getChannelsByUser(userId: string): Promise<ChannelWithUser[]> {
    const results = await db
      .select({
        id: channels.id,
        name: channels.name,
        description: channels.description,
        bannerUrl: channels.bannerUrl,
        userId: channels.userId,
        categoryId: channels.categoryId,
        subscriberCount: channels.subscriberCount,
        createdAt: channels.createdAt,
        updatedAt: channels.updatedAt,
        user: users,
        category: categories,
      })
      .from(channels)
      .leftJoin(users, eq(channels.userId, users.id))
      .leftJoin(categories, eq(channels.categoryId, categories.id))
      .where(eq(channels.userId, userId));

    return results.map((r) => ({
      id: r.id,
      name: r.name,
      description: r.description,
      bannerUrl: r.bannerUrl,
      userId: r.userId,
      categoryId: r.categoryId || undefined,
      subscriberCount: r.subscriberCount,
      createdAt: r.createdAt,
      updatedAt: r.updatedAt,
      user: r.user!,
      category: r.category || undefined,
    }));
  }

  async createChannel(channel: InsertChannel): Promise<Channel> {
    const [newChannel] = await db.insert(channels).values({
      name: channel.name,
      description: channel.description,
      categoryId: channel.categoryId,
      userId: channel.userId,
    }).returning();
    return newChannel;
  }

  async updateChannel(id: string, data: Partial<Channel>): Promise<Channel | undefined> {
    const [channel] = await db
      .update(channels)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(channels.id, id))
      .returning();
    return channel;
  }

  async deleteChannel(id: string): Promise<void> {
    // Step 1: Get all videos in this channel
    const channelVideos = await db
      .select({ id: videos.id })
      .from(videos)
      .where(eq(videos.channelId, id));
    
    // Step 2: For each video, delete likes on its comments (foreign key constraint)
    for (const video of channelVideos) {
      const videoComments = await db
        .select({ id: comments.id })
        .from(comments)
        .where(eq(comments.videoId, video.id));
      
      for (const comment of videoComments) {
        await db.delete(likes).where(eq(likes.commentId, comment.id));
      }
    }
    
    // Step 3: Delete all comments on channel videos
    for (const video of channelVideos) {
      await db.delete(comments).where(eq(comments.videoId, video.id));
    }
    
    // Step 4: Delete all likes on channel videos
    for (const video of channelVideos) {
      await db.delete(likes).where(eq(likes.videoId, video.id));
    }
    
    // Step 5: Delete all views on channel videos
    for (const video of channelVideos) {
      await db.delete(views).where(eq(views.videoId, video.id));
    }
    
    // Step 6: Delete all videos in the channel
    await db.delete(videos).where(eq(videos.channelId, id));
    
    // Step 7: Delete subscriptions to this channel
    await db.delete(subscriptions).where(eq(subscriptions.channelId, id));
    
    // Step 8: Delete the channel itself
    await db.delete(channels).where(eq(channels.id, id));
  }

  // Discussion operations
  async getDiscussions(categoryId?: string, channelId?: string): Promise<DiscussionWithUser[]> {
    let whereConditions = [];
    if (categoryId && categoryId !== 'all') {
      whereConditions.push(eq(discussions.categoryId, categoryId));
    }
    if (channelId) {
      whereConditions.push(eq(discussions.channelId, channelId));
    }
    
    const whereCondition = whereConditions.length > 0 ? and(...whereConditions) : undefined;

    const results = await db
      .select({
        id: discussions.id,
        title: discussions.title,
        content: discussions.content,
        userId: discussions.userId,
        categoryId: discussions.categoryId,
        channelId: discussions.channelId,
        viewCount: discussions.viewCount,
        createdAt: discussions.createdAt,
        updatedAt: discussions.updatedAt,
        user: users,
        category: categories,
      })
      .from(discussions)
      .leftJoin(users, eq(discussions.userId, users.id))
      .leftJoin(categories, eq(discussions.categoryId, categories.id))
      .where(whereCondition)
      .orderBy(desc(discussions.createdAt));

    return results.map((r) => ({
      id: r.id,
      title: r.title,
      content: r.content,
      userId: r.userId,
      categoryId: r.categoryId,
      channelId: r.channelId,
      viewCount: r.viewCount,
      createdAt: r.createdAt,
      updatedAt: r.updatedAt,
      user: r.user!,
      category: r.category,
    }));
  }

  async getDiscussion(id: string): Promise<DiscussionWithUser | undefined> {
    const [result] = await db
      .select({
        id: discussions.id,
        title: discussions.title,
        content: discussions.content,
        userId: discussions.userId,
        categoryId: discussions.categoryId,
        channelId: discussions.channelId,
        viewCount: discussions.viewCount,
        createdAt: discussions.createdAt,
        updatedAt: discussions.updatedAt,
        user: users,
        category: categories,
      })
      .from(discussions)
      .leftJoin(users, eq(discussions.userId, users.id))
      .leftJoin(categories, eq(discussions.categoryId, categories.id))
      .where(eq(discussions.id, id));

    if (!result) return undefined;

    return {
      id: result.id,
      title: result.title,
      content: result.content,
      userId: result.userId,
      categoryId: result.categoryId,
      channelId: result.channelId,
      viewCount: result.viewCount,
      createdAt: result.createdAt,
      updatedAt: result.updatedAt,
      user: result.user!,
      category: result.category,
    };
  }

  async createDiscussion(discussion: InsertDiscussion): Promise<Discussion> {
    const [newDiscussion] = await db.insert(discussions).values(discussion).returning();
    return newDiscussion;
  }

  async deleteDiscussion(id: string): Promise<void> {
    await db.delete(comments).where(eq(comments.discussionId, id));
    await db.delete(likes).where(eq(likes.discussionId, id));
    await db.delete(discussions).where(eq(discussions.id, id));
  }

  async getDiscussionsByUser(userId: string): Promise<DiscussionWithUser[]> {
    const results = await db
      .select({
        id: discussions.id,
        title: discussions.title,
        content: discussions.content,
        userId: discussions.userId,
        categoryId: discussions.categoryId,
        channelId: discussions.channelId,
        viewCount: discussions.viewCount,
        createdAt: discussions.createdAt,
        updatedAt: discussions.updatedAt,
        user: users,
        category: categories,
      })
      .from(discussions)
      .leftJoin(users, eq(discussions.userId, users.id))
      .leftJoin(categories, eq(discussions.categoryId, categories.id))
      .where(and(eq(discussions.userId, userId), sql`${discussions.channelId} IS NULL`));

    return results.map((r) => ({
      id: r.id,
      title: r.title,
      content: r.content,
      userId: r.userId,
      categoryId: r.categoryId,
      channelId: r.channelId,
      viewCount: r.viewCount,
      createdAt: r.createdAt,
      updatedAt: r.updatedAt,
      user: r.user!,
      category: r.category,
    }));
  }

  async incrementDiscussionViews(userId: string, discussionId: string): Promise<void> {
    await db
      .update(discussions)
      .set({ viewCount: sql`${discussions.viewCount} + 1` })
      .where(eq(discussions.id, discussionId));
  }

  // Comment operations
  async getCommentsByVideo(videoId: string): Promise<CommentWithUser[]> {
    const results = await db
      .select({
        id: comments.id,
        content: comments.content,
        userId: comments.userId,
        videoId: comments.videoId,
        discussionId: comments.discussionId,
        parentId: comments.parentId,
        createdAt: comments.createdAt,
        updatedAt: comments.updatedAt,
        user: users,
      })
      .from(comments)
      .leftJoin(users, eq(comments.userId, users.id))
      .where(eq(comments.videoId, videoId))
      .orderBy(desc(comments.createdAt));

    return results.map((r) => ({
      id: r.id,
      content: r.content,
      userId: r.userId,
      videoId: r.videoId,
      discussionId: r.discussionId,
      parentId: r.parentId,
      createdAt: r.createdAt,
      updatedAt: r.updatedAt,
      user: r.user!,
    }));
  }

  async getCommentsByDiscussion(discussionId: string): Promise<CommentWithUser[]> {
    const results = await db
      .select({
        id: comments.id,
        content: comments.content,
        userId: comments.userId,
        videoId: comments.videoId,
        discussionId: comments.discussionId,
        parentId: comments.parentId,
        createdAt: comments.createdAt,
        updatedAt: comments.updatedAt,
        user: users,
      })
      .from(comments)
      .leftJoin(users, eq(comments.userId, users.id))
      .where(eq(comments.discussionId, discussionId))
      .orderBy(desc(comments.createdAt));

    return results.map((r) => ({
      id: r.id,
      content: r.content,
      userId: r.userId,
      videoId: r.videoId,
      discussionId: r.discussionId,
      parentId: r.parentId,
      createdAt: r.createdAt,
      updatedAt: r.updatedAt,
      user: r.user!,
    }));
  }

  async getComment(id: string): Promise<Comment | undefined> {
    const [comment] = await db.select().from(comments).where(eq(comments.id, id));
    return comment;
  }

  async createComment(comment: InsertComment): Promise<Comment> {
    const [newComment] = await db.insert(comments).values(comment).returning();
    return newComment;
  }

  async deleteComment(id: string): Promise<void> {
    await db.delete(comments).where(eq(comments.id, id));
  }

  // Like operations
  async toggleLike(userId: string, targetId: string, type: 'video' | 'comment' | 'discussion'): Promise<boolean> {
    if (type === 'video') {
      const existingLike = await db.select().from(likes).where(and(eq(likes.userId, userId), eq(likes.videoId, targetId))).limit(1);
      if (existingLike.length > 0) {
        await db.delete(likes).where(eq(likes.id, existingLike[0].id));
        return false;
      }
      await db.insert(likes).values({ userId, videoId: targetId });
      return true;
    } else if (type === 'comment') {
      const existingLike = await db.select().from(likes).where(and(eq(likes.userId, userId), eq(likes.commentId, targetId))).limit(1);
      if (existingLike.length > 0) {
        await db.delete(likes).where(eq(likes.id, existingLike[0].id));
        return false;
      }
      await db.insert(likes).values({ userId, commentId: targetId });
      return true;
    } else {
      const existingLike = await db.select().from(likes).where(and(eq(likes.userId, userId), eq(likes.discussionId, targetId))).limit(1);
      if (existingLike.length > 0) {
        await db.delete(likes).where(eq(likes.id, existingLike[0].id));
        return false;
      }
      await db.insert(likes).values({ userId, discussionId: targetId });
      return true;
    }
  }

  async getLikeCount(targetId: string, type: 'video' | 'comment' | 'discussion'): Promise<number> {
    let whereClause;
    if (type === 'video') {
      whereClause = eq(likes.videoId, targetId);
    } else if (type === 'comment') {
      whereClause = eq(likes.commentId, targetId);
    } else {
      whereClause = eq(likes.discussionId, targetId);
    }
    
    const result = await db.select({ count: sql<number>`count(*)` }).from(likes).where(whereClause);
    return Number(result[0]?.count || 0);
  }

  async isLiked(userId: string, targetId: string, type: 'video' | 'comment' | 'discussion'): Promise<boolean> {
    const column = type === 'video' ? 'videoId' : type === 'comment' ? 'commentId' : 'discussionId';
    
    const result = await db
      .select()
      .from(likes)
      .where(and(eq(likes.userId, userId), eq(likes[column as keyof typeof likes] as any, targetId)));

    return result.length > 0;
  }

  // Category operations
  async getCategories(): Promise<Category[]> {
    return db.select().from(categories);
  }

  async createCategory(category: InsertCategory): Promise<Category> {
    const [newCategory] = await db.insert(categories).values(category).returning();
    return newCategory;
  }

  // Subscription operations
  async toggleSubscription(userId: string, channelId: string): Promise<boolean> {
    const existingSub = await db
      .select()
      .from(subscriptions)
      .where(and(eq(subscriptions.userId, userId), eq(subscriptions.channelId, channelId)));

    if (existingSub.length > 0) {
      await db.delete(subscriptions).where(eq(subscriptions.id, existingSub[0].id));
      await db
        .update(channels)
        .set({ subscriberCount: sql`${channels.subscriberCount} - 1` })
        .where(eq(channels.id, channelId));
      return false;
    }

    await db.insert(subscriptions).values({ userId, channelId });
    await db
      .update(channels)
      .set({ subscriberCount: sql`${channels.subscriberCount} + 1` })
      .where(eq(channels.id, channelId));
    return true;
  }

  async isSubscribed(userId: string, channelId: string): Promise<boolean> {
    const result = await db
      .select()
      .from(subscriptions)
      .where(and(eq(subscriptions.userId, userId), eq(subscriptions.channelId, channelId)));

    return result.length > 0;
  }

  // Search operations
  async searchUsers(query: string): Promise<User[]> {
    const results = await db
      .select()
      .from(users)
      .where(sql`${users.username} ILIKE ${`%${query}%`} OR ${users.firstName} ILIKE ${`%${query}%`} OR ${users.lastName} ILIKE ${`%${query}%`}`)
      .limit(20);
    return results;
  }
}

export const storage = new DatabaseStorage();
