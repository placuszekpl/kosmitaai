package pl.kosmita.crosshair;

import java.awt.Graphics2D;
import java.awt.image.BufferedImage;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import javax.imageio.ImageIO;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.GuiGraphicsExtractor;

final class CrosshairData {
    private static BufferedImage image = makePlus();
    private static int scale = 2;
    private static boolean enabled = true;
    private static Path file() {
        return Minecraft.getInstance().gameDirectory.toPath()
            .resolve("config").resolve("crosshaircreator").resolve("crosshair.png");
    }

    private CrosshairData() {}

    static boolean isEnabled() { return enabled; }
    static void toggleEnabled() { enabled = !enabled; }
    static int scale() { return scale; }
    static void changeScale(int amount) { scale = Math.max(1, Math.min(8, scale + amount)); }

    static BufferedImage image() { return image; }

    static void load() {
        try {
            if (Files.exists(file())) {
                BufferedImage loaded = ImageIO.read(file().toFile());
                if (loaded != null) image = normalize(loaded);
            }
        } catch (IOException ignored) {
        }
    }

    static boolean importPng(Path path) {
        try {
            BufferedImage loaded = ImageIO.read(path.toFile());
            if (loaded == null) return false;
            image = normalize(loaded);
            save();
            return true;
        } catch (IOException exception) {
            return false;
        }
    }

    static void save() {
        try {
            Files.createDirectories(file().getParent());
            ImageIO.write(image, "png", file().toFile());
        } catch (IOException ignored) {
        }
    }

    static void reset() {
        image = makePlus();
        scale = 2;
        enabled = true;
        save();
    }

    static void setPixel(int x, int y, boolean on) {
        if (x < 0 || y < 0 || x >= image.getWidth() || y >= image.getHeight()) return;
        image.setRGB(x, y, on ? 0xFFFFFFFF : 0x00000000);
        save();
    }

    static boolean pixelOn(int x, int y) {
        return (image.getRGB(x, y) >>> 24) != 0;
    }

    static void usePreset(String preset) {
        image = switch (preset) {
            case "dot" -> makeDot();
            case "x" -> makeX();
            default -> makePlus();
        };
        save();
    }

    static void drawPreview(GuiGraphicsExtractor graphics, int centerX, int centerY) {
        int drawWidth = image.getWidth() * scale;
        int drawHeight = image.getHeight() * scale;
        int left = centerX - drawWidth / 2;
        int top = centerY - drawHeight / 2;
        for (int y = 0; y < image.getHeight(); y++) {
            for (int x = 0; x < image.getWidth(); x++) {
                int color = image.getRGB(x, y);
                if ((color >>> 24) != 0) {
                    graphics.fill(left + x * scale, top + y * scale,
                        left + (x + 1) * scale, top + (y + 1) * scale, color);
                }
            }
        }
    }

    static void draw(GuiGraphicsExtractor graphics) {
        int width = graphics.guiWidth();
        int height = graphics.guiHeight();
        int drawWidth = image.getWidth() * scale;
        int drawHeight = image.getHeight() * scale;
        int left = width / 2 - drawWidth / 2;
        int top = height / 2 - drawHeight / 2;

        for (int y = 0; y < image.getHeight(); y++) {
            for (int x = 0; x < image.getWidth(); x++) {
                int color = image.getRGB(x, y);
                if ((color >>> 24) != 0) {
                    graphics.fill(left + x * scale, top + y * scale,
                        left + (x + 1) * scale, top + (y + 1) * scale, color);
                }
            }
        }
    }

    private static BufferedImage normalize(BufferedImage source) {
        int max = 15;
        double factor = Math.min(1.0, (double) max / Math.max(source.getWidth(), source.getHeight()));
        int w = Math.max(1, (int) Math.round(source.getWidth() * factor));
        int h = Math.max(1, (int) Math.round(source.getHeight() * factor));
        BufferedImage result = new BufferedImage(max, max, BufferedImage.TYPE_INT_ARGB);
        Graphics2D graphics = result.createGraphics();
        graphics.drawImage(source, (max - w) / 2, (max - h) / 2, w, h, null);
        graphics.dispose();
        return result;
    }

    private static BufferedImage makePlus() {
        BufferedImage result = new BufferedImage(15, 15, BufferedImage.TYPE_INT_ARGB);
        for (int i = 4; i <= 10; i++) {
            result.setRGB(7, i, 0xFFFFFFFF);
            result.setRGB(i, 7, 0xFFFFFFFF);
        }
        result.setRGB(7, 7, 0xFFFFFFFF);
        return result;
    }

    private static BufferedImage makeDot() {
        BufferedImage result = new BufferedImage(15, 15, BufferedImage.TYPE_INT_ARGB);
        result.setRGB(7, 7, 0xFFFFFFFF);
        return result;
    }

    private static BufferedImage makeX() {
        BufferedImage result = new BufferedImage(15, 15, BufferedImage.TYPE_INT_ARGB);
        for (int i = 4; i <= 10; i++) {
            result.setRGB(i, i, 0xFFFFFFFF);
            result.setRGB(14 - i, i, 0xFFFFFFFF);
        }
        return result;
    }
}
