package br.com.pontogarden.flora;

import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    private boolean isTotem() {
        return getResources().getBoolean(R.bool.flora_keep_screen_on);
    }

    @Override
    public void onCreate(android.os.Bundle savedInstanceState) {
        registerPlugin(GertecScannerPlugin.class);
        if (!isTotem()) registerPlugin(FloraGoogleAuthPlugin.class);
        super.onCreate(savedInstanceState);
        if (isTotem()) {
            getWindow().addFlags(android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            hideSystemBars();
        }
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        // Dialogs, the keyboard or a swipe can bring the bars back; hide them again.
        if (hasFocus && isTotem()) hideSystemBars();
    }

    // Totem in kiosk mode: the empty navigation bar must not keep its space
    // below the app's own bottom navigation.
    private void hideSystemBars() {
        WindowInsetsControllerCompat controller =
            WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        controller.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
        controller.hide(WindowInsetsCompat.Type.systemBars());
    }
}
