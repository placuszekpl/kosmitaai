package pl.kosmita.crosshair;

import com.mojang.blaze3d.platform.InputConstants;
import net.fabricmc.api.ClientModInitializer;
import net.fabricmc.fabric.api.client.event.lifecycle.v1.ClientTickEvents;
import net.fabricmc.fabric.api.client.keymapping.v1.KeyMappingHelper;
import net.fabricmc.fabric.api.client.rendering.v1.hud.HudElementRegistry;
import net.fabricmc.fabric.api.client.rendering.v1.hud.VanillaHudElements;
import net.minecraft.client.KeyMapping;
import net.minecraft.client.Minecraft;
import net.minecraft.resources.Identifier;

public final class CrosshairCreatorClient implements ClientModInitializer {
    private static final KeyMapping.Category CATEGORY =
        KeyMapping.Category.register(Identifier.fromNamespaceAndPath("crosshaircreator", "main"));
    private static final KeyMapping OPEN_MENU = KeyMappingHelper.registerKeyMapping(
        new KeyMapping("key.crosshaircreator.open", InputConstants.Type.KEYSYM,
            InputConstants.KEY_C, CATEGORY)
    );

    @Override
    public void onInitializeClient() {
        CrosshairData.load();

        ClientTickEvents.END_CLIENT_TICK.register(client -> {
            while (OPEN_MENU.consumeClick()) {
                if (client.player != null) {
                    client.setScreenAndShow(new CrosshairScreen());
                }
            }
        });

        HudElementRegistry.replaceElement(VanillaHudElements.CROSSHAIR, original -> (graphics, deltaTracker) -> {
            Minecraft client = Minecraft.getInstance();
            if (client.player == null || !CrosshairData.isEnabled()) {
                original.extractRenderState(graphics, deltaTracker);
                return;
            }
            CrosshairData.draw(graphics);
        });
    }
}
