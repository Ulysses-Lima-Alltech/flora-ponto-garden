package br.com.pontogarden.flora;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(android.os.Bundle savedInstanceState) {
        registerPlugin(GertecScannerPlugin.class);
        if (!getResources().getBoolean(R.bool.flora_keep_screen_on)) registerPlugin(FloraGoogleAuthPlugin.class);
        super.onCreate(savedInstanceState);
        if (getResources().getBoolean(R.bool.flora_keep_screen_on)) {
            getWindow().addFlags(android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        }
    }
}
