import "dotenv/config";
import { app } from "./app.js";
import { startOrderSimulator } from "./order-lifecycle.js";

const PORT = Number(process.env.PORT || 4000);

app.listen(PORT, "127.0.0.1", () => {
  console.log(`Twiggy API running at http://localhost:${PORT}`);

  startOrderSimulator();
});