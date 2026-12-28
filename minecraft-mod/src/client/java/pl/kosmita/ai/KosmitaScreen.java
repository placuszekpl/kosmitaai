package pl.kosmita.ai;

import java.util.ArrayList;
import java.util.List;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.GuiGraphicsExtractor;
import net.minecraft.client.gui.components.Button;
import net.minecraft.client.gui.components.EditBox;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.network.chat.Component;
import net.minecraft.util.FormattedCharSequence;

public final class KosmitaScreen extends Screen {
    private static final int PANEL_MAX_WIDTH = 520;
    private static final int LINE_HEIGHT = 12;

    private final List<ChatMessage> messages = new ArrayList<>();
    private EditBox input;
    // Number of rendered chat rows to keep above the newest message.
    private int scrollOffset;

    private record ChatMessage(String text, boolean fromUser) {}
    private record ChatLine(FormattedCharSequence text, boolean fromUser, boolean gap) {}

    public KosmitaScreen() {
        super(Component.translatable("kosmitaai.title"));
        messages.add(new ChatMessage(Component.translatable("kosmitaai.welcome").getString(), false));
        messages.add(new ChatMessage(Component.translatable("kosmitaai.ask_anything").getString(), false));
    }

    private int panelWidth() {
        return Math.min(PANEL_MAX_WIDTH, this.width - 30);
    }

    private int panelLeft() {
        return (this.width - panelWidth()) / 2;
    }

    @Override
    protected void init() {
        int panelWidth = panelWidth();
        int left = panelLeft();

        input = new EditBox(this.font, left + 14, this.height - 54, panelWidth - 126, 24,
            Component.translatable("kosmitaai.input"));
        input.setMaxLength(1000);
        addRenderableWidget(input);

        addRenderableWidget(Button.builder(Component.translatable("kosmitaai.send"), button -> send())
            .bounds(left + panelWidth - 102, this.height - 54, 88, 24).build());

        addRenderableWidget(Button.builder(Component.translatable("kosmitaai.clear"), button -> {
            messages.clear();
            scrollOffset = 0;
            KosmitaApi.clearHistory();
            messages.add(new ChatMessage(
                Component.translatable("kosmitaai.history_cleared").getString(), false));
        }).bounds(left + panelWidth - 84, this.height - 84, 70, 20).build());

        setInitialFocus(input);
    }

    private void send() {
        String prompt = input.getValue().trim();
        if (prompt.isEmpty()) return;

        input.setValue("");
        messages.add(new ChatMessage(Component.translatable("kosmitaai.you", prompt).getString(), true));
        messages.add(new ChatMessage(Component.translatable("kosmitaai.thinking").getString(), false));
        scrollOffset = 0;

        String language = Minecraft.getInstance().getLanguageManager().getSelected();
        KosmitaApi.ask(prompt, language, answer -> Minecraft.getInstance().execute(() -> {
            if (!messages.isEmpty() && messages.get(messages.size() - 1).text()
                .equals(Component.translatable("kosmitaai.thinking").getString())) {
                messages.remove(messages.size() - 1);
            }
            messages.add(new ChatMessage(Component.translatable("kosmitaai.answer", answer).getString(), false));
            // Follow the newest reply unless the player has deliberately scrolled up.
            if (scrollOffset == 0) scrollOffset = 0;
        }));
    }

    private List<ChatLine> buildChatLines(int textWidth) {
        List<ChatLine> result = new ArrayList<>();
        for (ChatMessage message : messages) {
            String normalized = message.text().replace("\r", "");
            String[] paragraphs = normalized.split("\n", -1);
            for (String paragraph : paragraphs) {
                List<FormattedCharSequence> wrapped =
                    this.font.split(Component.literal(paragraph.isEmpty() ? " " : paragraph), textWidth);
                if (wrapped.isEmpty()) {
                    wrapped = this.font.split(Component.literal(" "), textWidth);
                }
                for (FormattedCharSequence line : wrapped) {
                    result.add(new ChatLine(line, message.fromUser(), false));
                }
            }
            result.add(new ChatLine(null, message.fromUser(), true));
        }
        return result;
    }

    @Override
    public boolean mouseScrolled(double mouseX, double mouseY, double horizontalAmount, double verticalAmount) {
        int left = panelLeft();
        int right = left + panelWidth();
        int chatTop = 86;
        int chatBottom = this.height - 96;

        if (mouseX >= left && mouseX <= right && mouseY >= chatTop && mouseY <= chatBottom) {
            int textWidth = Math.max(40, panelWidth() - 54);
            int visibleRows = Math.max(1, (chatBottom - chatTop) / LINE_HEIGHT);
            int maxOffset = Math.max(0, buildChatLines(textWidth).size() - visibleRows);
            int step = Math.max(1, (int) Math.ceil(Math.abs(verticalAmount) * 3.0));
            if (verticalAmount > 0) {
                scrollOffset = Math.min(maxOffset, scrollOffset + step);
            } else if (verticalAmount < 0) {
                scrollOffset = Math.max(0, scrollOffset - step);
            }
            return true;
        }
        return super.mouseScrolled(mouseX, mouseY, horizontalAmount, verticalAmount);
    }

    @Override
    public void extractRenderState(GuiGraphicsExtractor graphics, int mouseX, int mouseY, float delta) {
        int panelWidth = panelWidth();
        int left = panelLeft();
        int top = 24;
        int bottom = this.height - 38;
        int panelRight = left + panelWidth;

        // KosmitaAI dark-purple panel, matching the website palette.
        graphics.fill(left, top, panelRight, bottom, 0xF0191723);
        graphics.fill(left, top, panelRight, top + 3, 0xFF8957E5);
        graphics.fill(left + 1, top + 1, panelRight - 1, bottom - 1, 0xFF191723);
        graphics.text(this.font, Component.translatable("kosmitaai.title"),
            left + 14, top + 12, 0xFFC5A5FF);
        graphics.text(this.font, Component.translatable("kosmitaai.connected"),
            left + 14, top + 28, 0xFFAAA3B5);
        graphics.fill(left + 12, top + 44, panelRight - 12, top + 45, 0xFF30283E);

        int chatTop = top + 54;
        int chatBottom = bottom - 56;
        int textLeft = left + 14;
        int textWidth = Math.max(40, panelWidth - 54);
        int visibleRows = Math.max(1, (chatBottom - chatTop) / LINE_HEIGHT);

        List<ChatLine> wrappedLines = buildChatLines(textWidth);
        int maxOffset = Math.max(0, wrappedLines.size() - visibleRows);
        scrollOffset = Math.min(scrollOffset, maxOffset);

        int start = Math.max(0, wrappedLines.size() - visibleRows - scrollOffset);
        int end = Math.min(wrappedLines.size(), start + visibleRows);
        int y = chatTop;

        for (int i = start; i < end; i++) {
            ChatLine line = wrappedLines.get(i);
            if (line.gap()) {
                y += 5;
                continue;
            }

            int textLineWidth = this.font.width(line.text());
            int bubbleWidth = Math.min(textWidth, Math.max(22, textLineWidth + 16));
            int bubbleLeft = line.fromUser()
                ? textLeft + textWidth - bubbleWidth
                : textLeft;
            int bubbleColor = line.fromUser() ? 0xFF382750 : 0xFF24202F;
            int textColor = line.fromUser() ? 0xFFF4F0FA : 0xFFC5A5FF;

            graphics.fill(bubbleLeft, y - 2, bubbleLeft + bubbleWidth, y + 10, bubbleColor);
            graphics.text(this.font, line.text(), bubbleLeft + 8, y, textColor);
            y += LINE_HEIGHT;
        }

        // A small scrollbar makes older parts of long replies easy to find.
        int trackX = panelRight - 13;
        int trackTop = chatTop;
        int trackBottom = chatBottom;
        graphics.fill(trackX, trackTop, trackX + 2, trackBottom, 0xFF30283E);
        if (wrappedLines.size() > visibleRows) {
            int trackHeight = trackBottom - trackTop;
            int thumbHeight = Math.max(14, trackHeight * visibleRows / wrappedLines.size());
            int thumbTravel = Math.max(0, trackHeight - thumbHeight);
            int thumbY = trackTop + (maxOffset == 0 ? 0 : thumbTravel * (maxOffset - scrollOffset) / maxOffset);
            graphics.fill(trackX - 1, thumbY, trackX + 3, thumbY + thumbHeight, 0xFF8957E5);
        }

        // Input area.
        graphics.fill(left + 12, this.height - 60, panelRight - 12, this.height - 59, 0xFF30283E);
        super.extractRenderState(graphics, mouseX, mouseY, delta);
    }

    @Override
    public boolean isPauseScreen() {
        return false;
    }
}
