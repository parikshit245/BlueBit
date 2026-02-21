import express from "express";
import simpleGit from "simple-git";
import fs from "fs";
import path from "path";
import cors from "cors";

const app = express();
app.use(cors());
app.use(express.json());

const BASE_REPO_PATH = path.join(process.cwd(), "repos");

// Ensure repo directory exists
if (!fs.existsSync(BASE_REPO_PATH)) {
  fs.mkdirSync(BASE_REPO_PATH);
}

app.post("/analyze", async (req, res) => {
  try {
    const { repoUrl } = req.body;

    if (!repoUrl) {
      return res.status(400).json({ error: "Repository URL required" });
    }

    const repoName = repoUrl.split("/").pop().replace(".git", "");
    const localPath = path.join(BASE_REPO_PATH, repoName);

    const git = simpleGit();

    // Clone if not already cloned
    if (!fs.existsSync(localPath)) {
      console.log("Cloning repository...");
      await git.clone(repoUrl, localPath);
    }

    const repoGit = simpleGit(localPath);

    console.log("Extracting git logs...");

    const rawLog = await repoGit.raw([
      "log",
      "--all",
      "--numstat",
      "--date=iso",
      '--pretty=format:%H|%an|%ae|%ad|%s'
    ]);

    const parsedData = parseGitLog(rawLog);

    res.json({
      success: true,
      totalCommits: parsedData.length,
      data: parsedData
    });

  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Failed to analyze repository" });
  }
});

app.listen(5000, () => {
  console.log("Server running on port 5000");
});


// --------------------
// Parser Function
// --------------------

function parseGitLog(rawLog) {
  const lines = rawLog.split("\n");
  const commits = [];
  let currentCommit = null;

  for (let line of lines) {
    if (!line.trim()) continue;

    // If line contains commit metadata
    if (line.includes("|") && line.split("|").length === 5) {
      if (currentCommit) {
        commits.push(currentCommit);
      }

      const [hash, author, email, date, message] = line.split("|");

      currentCommit = {
        hash,
        author,
        email,
        date,
        message,
        files: []
      };
    }
    // If line contains file stats
    else if (currentCommit) {
      const parts = line.split("\t");
      if (parts.length === 3) {
        const [added, deleted, file] = parts;

        currentCommit.files.push({
          file,
          added: added === "-" ? 0 : parseInt(added),
          deleted: deleted === "-" ? 0 : parseInt(deleted)
        });
      }
    }
  }

  if (currentCommit) {
    commits.push(currentCommit);
  }

  return commits;
}