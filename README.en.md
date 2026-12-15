# Our Time Machine

[简体中文](README.md) · [Contributing](CONTRIBUTING.md) · [Deployment guide in Chinese](docs/deployment.md)

A self-hosted photo journal for two people. Create a shared space, invite your partner, and post a photo with a date, a place and a note. The server stores the original files and generates thumbnails for the timeline.

<p>
  <img src="docs/images/home.png" width="30%" alt="Home screen">
  <img src="docs/images/feed.png" width="30%" alt="Shared timeline with a photo and a comment">
  <img src="docs/images/pet.png" width="30%" alt="Local pet demo">
</p>

The interface is in Chinese. Profiles, posts, photos, places, likes and comments sync through the Fastify API. Moods, questions, wishes, anniversaries and the scripted pet demo stay on the current device.

## Try it locally

Use Node.js 22.20+ or 24 LTS with npm. In the project root, install dependencies and start the API.

```sh
npm ci
npm --prefix server ci
npm --prefix server run dev
```

Run `npm run dev:web` in a second terminal. Open the [timeline](http://127.0.0.1:5178/#/pages/feed/index) as 小南, create a space and copy the invitation code. In a private browser window, sign in as 阿北 and join. Post a test photo, then refresh the other window to view and comment on it.

The web preview uses local development identities. Production sign-in requires a WeChat Mini Program. Use your own AppID and HTTPS API origin for release builds. Store the WeChat secret on the server only. Verify sign-in, permissions and media handling on real devices before deployment.

## Data and privacy

The Vue 3 and uni-app client talks to a single Node.js process using Fastify, SQLite and Sharp. Each post accepts up to nine images of 200 MiB each. Originals may include EXIF location data. Anyone holding a valid signed URL can view the image for up to one hour. Server operators can read files. There is no end-to-end encryption.

Removing a post revokes access but may retain files on disk. Back up the database, media and avatars together. Monitor disk usage and test restoring a backup before relying on the service.

## License

The project code uses the [MIT License](LICENSE). [Lucide icons](src/static/icons/LICENSE) retain their own license. See the [demo artwork notes](src/static/demo/SOURCE.md) for image provenance.
