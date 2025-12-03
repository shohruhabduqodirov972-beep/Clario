import express, { type Express } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import { setupAuth, isAuthenticated } from "./replitAuth";
import multer from "multer";
import path from "path";
import fs from "fs";
import { execSync } from "child_process";
// @ts-ignore
import ffprobeStatic from "ffprobe-static";
import { sql } from "drizzle-orm";
import { moderateVideoContent } from "./moderation";

const uploadDir = path.join(process.cwd(), "uploads");
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

const upload = multer({
  storage: multer.diskStorage({
    destination: uploadDir,
    filename: (req, file, cb) => {
      const uniqueSuffix = Date.now() + "-" + Math.round(Math.random() * 1e9);
      cb(null, uniqueSuffix + path.extname(file.originalname));
    },
  }),
  limits: { fileSize: 500 * 1024 * 1024 }, // 500MB limit
});

// Function to get video duration
function getVideoDuration(filePath: string): number {
  try {
    const cmd = `${ffprobeStatic.path} -v error -show_entries format=duration -of default=noprint_wrappers=1:nokey=1:noprint_wrappers=1 "${filePath}"`;
    const output = execSync(cmd, { encoding: "utf-8" });
    return Math.round(parseFloat(output.trim()));
  } catch (error) {
    console.error("Error getting video duration:", error);
    return 0;
  }
}

export async function registerRoutes(
  httpServer: Server,
  app: Express
): Promise<Server> {
  // Serve uploaded files
  app.use("/uploads", (req, res, next) => {
    res.setHeader("Access-Control-Allow-Origin", "*");
    next();
  }, express.static(uploadDir));

  // Auth middleware
  await setupAuth(app);

  // Auth routes
  app.get("/api/auth/user", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const user = await storage.getUser(userId);
      res.json(user);
    } catch (error) {
      console.error("Error fetching user:", error);
      res.status(500).json({ message: "Failed to fetch user" });
    }
  });

  // User routes
  app.patch("/api/users/profile", isAuthenticated, upload.single("profileImage"), async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const { firstName, lastName, bio, username } = req.body;
      const updateData: any = { firstName, lastName, bio, username };
      
      // Handle profile image upload
      if (req.file) {
        updateData.profileImageUrl = `/uploads/${req.file.filename}`;
      }
      
      const user = await storage.updateUser(userId, updateData);
      res.json(user);
    } catch (error) {
      console.error("Error updating profile:", error);
      res.status(500).json({ message: "Failed to update profile" });
    }
  });

  // Get user by ID
  app.get("/api/users/:userId", async (req, res) => {
    try {
      const user = await storage.getUser(req.params.userId);
      if (!user) {
        return res.status(404).json({ message: "User not found" });
      }
      res.json(user);
    } catch (error) {
      console.error("Error fetching user:", error);
      res.status(500).json({ message: "Failed to fetch user" });
    }
  });

  // Search route
  app.get("/api/search", async (req, res) => {
    try {
      const query = req.query.q as string;
      if (!query || query.length < 2) {
        return res.json([]);
      }
      const results = await storage.searchUsers(query);
      res.json(results);
    } catch (error) {
      console.error("Error searching users:", error);
      res.status(500).json({ message: "Failed to search users" });
    }
  });

  app.get("/api/users/:userId/videos", isAuthenticated, async (req: any, res) => {
    try {
      const videos = await storage.getVideos({ userId: req.params.userId });
      res.json(videos);
    } catch (error) {
      console.error("Error fetching user videos:", error);
      res.status(500).json({ message: "Failed to fetch videos" });
    }
  });

  app.get("/api/users/:userId/channels", isAuthenticated, async (req: any, res) => {
    try {
      const channels = await storage.getChannelsByUser(req.params.userId);
      res.json(channels);
    } catch (error) {
      console.error("Error fetching user channels:", error);
      res.status(500).json({ message: "Failed to fetch channels" });
    }
  });

  app.get("/api/users/:userId/discussions", isAuthenticated, async (req: any, res) => {
    try {
      const discussions = await storage.getDiscussionsByUser(req.params.userId);
      res.json(discussions);
    } catch (error) {
      console.error("Error fetching user discussions:", error);
      res.status(500).json({ message: "Failed to fetch discussions" });
    }
  });

  // Video routes
  app.get("/api/videos", async (req, res) => {
    try {
      const { category, isShort } = req.query;
      const videos = await storage.getVideos({
        categoryId: category as string,
        isShort: isShort === "true",
      });
      res.json(videos);
    } catch (error) {
      console.error("Error fetching videos:", error);
      res.status(500).json({ message: "Failed to fetch videos" });
    }
  });

  app.get("/api/videos/:id", async (req, res) => {
    try {
      const video = await storage.getVideo(req.params.id);
      if (!video) {
        return res.status(404).json({ message: "Video not found" });
      }
      
      const likeCount = await storage.getLikeCount(req.params.id, "video");
      res.json({ ...video, likeCount });
    } catch (error) {
      console.error("Error fetching video:", error);
      res.status(500).json({ message: "Failed to fetch video" });
    }
  });

  app.post("/api/videos/:id/view", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      await storage.incrementVideoViews(userId, req.params.id);
      res.json({ success: true });
    } catch (error) {
      console.error("Error recording view:", error);
      res.status(500).json({ message: "Failed to record view" });
    }
  });

  app.post(
    "/api/videos",
    isAuthenticated,
    upload.fields([
      { name: "video", maxCount: 1 },
      { name: "thumbnail", maxCount: 1 },
    ]),
    async (req: any, res) => {
      try {
        const userId = req.user.claims.sub;
        const files = req.files as { [fieldname: string]: Express.Multer.File[] };

        if (!files.video?.[0]) {
          return res.status(400).json({ message: "Video file is required" });
        }

        if (!req.body.categoryId) {
          return res.status(400).json({ message: "Category is required" });
        }

        if (!req.body.channelId) {
          return res.status(400).json({ message: "Channel is required" });
        }

        const videoFile = files.video[0];
        const thumbnailFile = files.thumbnail?.[0];
        const videoPath = path.join(uploadDir, videoFile.filename);
        const duration = getVideoDuration(videoPath);

        // AI Content Moderation: Verify video matches the selected category
        const moderation = await moderateVideoContent(
          videoPath,
          req.body.categoryId,
          req.body.title,
          req.body.description || ""
        );

        if (!moderation.approved) {
          // Delete the uploaded video file
          fs.unlinkSync(videoPath);
          if (thumbnailFile) {
            const thumbnailPath = path.join(uploadDir, thumbnailFile.filename);
            if (fs.existsSync(thumbnailPath)) {
              fs.unlinkSync(thumbnailPath);
            }
          }
          return res.status(400).json({
            message: "Video content does not match the selected category",
            reason: moderation.reason,
          });
        }

        const video = await storage.createVideo({
          title: req.body.title,
          description: req.body.description || "",
          videoUrl: `/uploads/${videoFile.filename}`,
          thumbnailUrl: thumbnailFile ? `/uploads/${thumbnailFile.filename}` : null,
          duration: duration || null,
          isShort: req.body.isShort === "true",
          categoryId: req.body.categoryId || null,
          channelId: req.body.channelId || null,
          userId,
        });

        res.status(201).json(video);
      } catch (error) {
        console.error("Error creating video:", error);
        res.status(500).json({ message: "Failed to create video" });
      }
    }
  );

  app.post("/api/videos/:id/like", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const liked = await storage.toggleLike(userId, req.params.id, "video");
      const likeCount = await storage.getLikeCount(req.params.id, "video");
      res.json({ liked, likeCount });
    } catch (error) {
      console.error("Error toggling like:", error);
      res.status(500).json({ message: "Failed to toggle like" });
    }
  });

  app.get("/api/videos/:id/comments", async (req, res) => {
    try {
      const comments = await storage.getCommentsByVideo(req.params.id);
      res.json(comments);
    } catch (error) {
      console.error("Error fetching comments:", error);
      res.status(500).json({ message: "Failed to fetch comments" });
    }
  });

  app.post("/api/videos/:id/comments", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const comment = await storage.createComment({
        content: req.body.content,
        userId,
        videoId: req.params.id,
      });
      res.status(201).json(comment);
    } catch (error) {
      console.error("Error creating comment:", error);
      res.status(500).json({ message: "Failed to create comment" });
    }
  });

  app.patch(
    "/api/videos/:id",
    isAuthenticated,
    upload.fields([{ name: "thumbnail", maxCount: 1 }]),
    async (req: any, res) => {
      try {
        const userId = req.user.claims.sub;
        const video = await storage.getVideo(req.params.id);
        
        if (!video) {
          return res.status(404).json({ message: "Video not found" });
        }
        
        if (video.userId !== userId) {
          return res.status(403).json({ message: "Unauthorized" });
        }
        
        const files = req.files as { [fieldname: string]: Express.Multer.File[] };
        const thumbnailFile = files.thumbnail?.[0];
        
        const updatedVideo = await storage.updateVideo(req.params.id, {
          title: req.body.title || video.title,
          description: req.body.description !== undefined ? req.body.description : video.description,
          thumbnailUrl: thumbnailFile ? `/uploads/${thumbnailFile.filename}` : video.thumbnailUrl,
        });
        
        res.json(updatedVideo);
      } catch (error) {
        console.error("Error updating video:", error);
        res.status(500).json({ message: "Failed to update video" });
      }
    }
  );

  app.delete("/api/videos/:id", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user?.claims?.sub;
      if (!userId) {
        console.error("No user ID in request");
        return res.status(401).json({ message: "Unauthorized" });
      }
      
      const video = await storage.getVideo(req.params.id);
      if (!video) {
        return res.status(404).json({ message: "Video not found" });
      }
      
      if (video.userId !== userId) {
        console.error(`User ${userId} trying to delete video owned by ${video.userId}`);
        return res.status(403).json({ message: "Unauthorized" });
      }
      
      // Delete video files from disk asynchronously
      if (video.videoUrl) {
        const videoPath = path.join(process.cwd(), video.videoUrl);
        if (fs.existsSync(videoPath)) {
          try {
            fs.unlinkSync(videoPath);
            console.log(`Deleted video file: ${videoPath}`);
          } catch (err) {
            console.warn("Failed to delete video file:", err);
          }
        }
      }
      
      // Delete thumbnail file from disk if it exists
      if (video.thumbnailUrl) {
        const thumbnailPath = path.join(process.cwd(), video.thumbnailUrl);
        if (fs.existsSync(thumbnailPath)) {
          try {
            fs.unlinkSync(thumbnailPath);
            console.log(`Deleted thumbnail file: ${thumbnailPath}`);
          } catch (err) {
            console.warn("Failed to delete thumbnail file:", err);
          }
        }
      }
      
      // Delete from database
      await storage.deleteVideo(req.params.id);
      console.log(`Deleted video ${req.params.id} from database`);
      
      res.json({ success: true });
    } catch (error) {
      console.error("Error deleting video:", error);
      res.status(500).json({ message: "Failed to delete video" });
    }
  });

  app.post("/api/comments/:id/like", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const liked = await storage.toggleLike(userId, req.params.id, "comment");
      const likeCount = await storage.getLikeCount(req.params.id, "comment");
      res.json({ liked, likeCount });
    } catch (error) {
      console.error("Error toggling comment like:", error);
      res.status(500).json({ message: "Failed to toggle like" });
    }
  });

  app.delete("/api/comments/:id", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const comment = await storage.getComment(req.params.id);
      if (!comment) {
        return res.status(404).json({ message: "Comment not found" });
      }
      if (comment.userId !== userId) {
        return res.status(403).json({ message: "Unauthorized" });
      }
      await storage.deleteComment(req.params.id);
      res.json({ success: true });
    } catch (error) {
      console.error("Error deleting comment:", error);
      res.status(500).json({ message: "Failed to delete comment" });
    }
  });

  // Channel routes
  app.get("/api/channels", async (req, res) => {
    try {
      const categoryId = req.query.category as string | undefined;
      const channels = await storage.getChannels(categoryId);
      res.json(channels);
    } catch (error) {
      console.error("Error fetching channels:", error);
      res.status(500).json({ message: "Failed to fetch channels" });
    }
  });

  app.get("/api/channels/:id", async (req, res) => {
    try {
      const channel = await storage.getChannel(req.params.id);
      if (!channel) {
        return res.status(404).json({ message: "Channel not found" });
      }
      res.json(channel);
    } catch (error) {
      console.error("Error fetching channel:", error);
      res.status(500).json({ message: "Failed to fetch channel" });
    }
  });

  app.post("/api/channels", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      
      if (!req.body.name) {
        return res.status(400).json({ message: "Channel name is required" });
      }
      
      const channel = await storage.createChannel({
        name: req.body.name,
        description: req.body.description || "",
        categoryId: req.body.categoryId,
        userId,
      });
      res.status(201).json(channel);
    } catch (error) {
      console.error("Error creating channel:", error);
      res.status(500).json({ message: "Failed to create channel" });
    }
  });

  app.delete("/api/channels/:id", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user?.claims?.sub;
      if (!userId) {
        console.error("No user ID in request");
        return res.status(401).json({ message: "Unauthorized" });
      }
      
      const channel = await storage.getChannel(req.params.id);
      if (!channel) {
        return res.status(404).json({ message: "Channel not found" });
      }
      
      if (channel.userId !== userId) {
        console.error(`User ${userId} trying to delete channel owned by ${channel.userId}`);
        return res.status(403).json({ message: "Unauthorized" });
      }
      
      // Delete channel banner from disk if it exists
      if (channel.bannerUrl) {
        const bannerPath = path.join(process.cwd(), channel.bannerUrl);
        if (fs.existsSync(bannerPath)) {
          try {
            fs.unlinkSync(bannerPath);
            console.log(`Deleted channel banner: ${bannerPath}`);
          } catch (err) {
            console.warn("Failed to delete channel banner:", err);
          }
        }
      }
      
      // Delete channel and all related data from database
      await storage.deleteChannel(req.params.id);
      console.log(`Deleted channel ${req.params.id} from database`);
      
      res.json({ success: true });
    } catch (error) {
      console.error("Error deleting channel:", error);
      res.status(500).json({ message: "Failed to delete channel" });
    }
  });

  app.post("/api/channels/:id/subscribe", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const subscribed = await storage.toggleSubscription(userId, req.params.id);
      res.json({ subscribed });
    } catch (error) {
      console.error("Error toggling subscription:", error);
      res.status(500).json({ message: "Failed to toggle subscription" });
    }
  });

  app.get("/api/channels/subscriptions/:userId", isAuthenticated, async (req: any, res) => {
    try {
      const currentUserId = req.user.claims.sub;
      const targetUserId = req.params.userId;
      const userChannels = await storage.getChannelsByUser(targetUserId);
      
      if (userChannels.length === 0) {
        return res.json({ isSubscribed: false });
      }
      
      const isSubscribed = await storage.isSubscribed(currentUserId, userChannels[0].id);
      res.json({ isSubscribed });
    } catch (error) {
      console.error("Error checking subscription:", error);
      res.status(500).json({ message: "Failed to check subscription" });
    }
  });

  app.post("/api/channels/toggle-subscription/:userId", isAuthenticated, async (req: any, res) => {
    try {
      const currentUserId = req.user.claims.sub;
      const targetUserId = req.params.userId;
      
      if (currentUserId === targetUserId) {
        return res.status(400).json({ message: "Cannot subscribe to yourself" });
      }
      
      const userChannels = await storage.getChannelsByUser(targetUserId);
      
      if (userChannels.length === 0) {
        return res.status(404).json({ message: "User has no channels" });
      }
      
      const subscribed = await storage.toggleSubscription(currentUserId, userChannels[0].id);
      res.json({ subscribed });
    } catch (error) {
      console.error("Error toggling subscription:", error);
      res.status(500).json({ message: "Failed to toggle subscription" });
    }
  });

  // Discussion routes
  app.get("/api/discussions", async (req, res) => {
    try {
      const { category, channelId } = req.query;
      const discussions = await storage.getDiscussions(category as string, channelId as string);
      res.json(discussions);
    } catch (error) {
      console.error("Error fetching discussions:", error);
      res.status(500).json({ message: "Failed to fetch discussions" });
    }
  });

  app.get("/api/discussions/:id", async (req, res) => {
    try {
      const discussion = await storage.getDiscussion(req.params.id);
      if (!discussion) {
        return res.status(404).json({ message: "Discussion not found" });
      }
      res.json(discussion);
    } catch (error) {
      console.error("Error fetching discussion:", error);
      res.status(500).json({ message: "Failed to fetch discussion" });
    }
  });

  app.post("/api/discussions", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const { title, content, categoryId, channelId } = req.body;

      // If creating a discussion for a channel, verify the user is the channel owner
      if (channelId) {
        const channel = await storage.getChannel(channelId);
        if (!channel) {
          return res.status(404).json({ message: "Channel not found" });
        }
        if (channel.userId !== userId) {
          return res.status(403).json({ message: "Only channel owner can create discussions" });
        }
      }

      const discussion = await storage.createDiscussion({
        title,
        content,
        categoryId: categoryId || null,
        channelId: channelId || null,
        userId,
      });
      res.status(201).json(discussion);
    } catch (error) {
      console.error("Error creating discussion:", error);
      res.status(500).json({ message: "Failed to create discussion" });
    }
  });

  app.post("/api/discussions/:id/like", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const liked = await storage.toggleLike(userId, req.params.id, "discussion");
      const likeCount = await storage.getLikeCount(req.params.id, "discussion");
      res.json({ liked, likeCount });
    } catch (error) {
      console.error("Error toggling like:", error);
      res.status(500).json({ message: "Failed to toggle like" });
    }
  });

  app.get("/api/discussions/:id/comments", async (req, res) => {
    try {
      const comments = await storage.getCommentsByDiscussion(req.params.id);
      res.json(comments);
    } catch (error) {
      console.error("Error fetching comments:", error);
      res.status(500).json({ message: "Failed to fetch comments" });
    }
  });

  app.post("/api/discussions/:id/comments", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const comment = await storage.createComment({
        content: req.body.content,
        userId,
        discussionId: req.params.id,
      });
      res.status(201).json(comment);
    } catch (error) {
      console.error("Error creating comment:", error);
      res.status(500).json({ message: "Failed to create comment" });
    }
  });

  app.post("/api/discussions/:id/view", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      await storage.incrementDiscussionViews(userId, req.params.id);
      res.json({ success: true });
    } catch (error) {
      console.error("Error incrementing view:", error);
      res.status(500).json({ message: "Failed to increment view" });
    }
  });

  app.delete("/api/discussions/:id", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const discussion = await storage.getDiscussion(req.params.id);
      if (!discussion) {
        return res.status(404).json({ message: "Discussion not found" });
      }
      if (discussion.userId !== userId) {
        return res.status(403).json({ message: "Unauthorized" });
      }
      await storage.deleteDiscussion(req.params.id);
      res.json({ success: true });
    } catch (error) {
      console.error("Error deleting discussion:", error);
      res.status(500).json({ message: "Failed to delete discussion" });
    }
  });

  app.delete("/api/discussions/:id/comments/:commentId", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const comment = await storage.getComment(req.params.commentId);
      if (!comment) {
        return res.status(404).json({ message: "Comment not found" });
      }
      if (comment.userId !== userId) {
        return res.status(403).json({ message: "Unauthorized" });
      }
      await storage.deleteComment(req.params.commentId);
      res.json({ success: true });
    } catch (error) {
      console.error("Error deleting comment:", error);
      res.status(500).json({ message: "Failed to delete comment" });
    }
  });

  // Category routes
  app.get("/api/categories", async (req, res) => {
    try {
      const categories = await storage.getCategories();
      res.json(categories);
    } catch (error) {
      console.error("Error fetching categories:", error);
      res.status(500).json({ message: "Failed to fetch categories" });
    }
  });

  return httpServer;
}
