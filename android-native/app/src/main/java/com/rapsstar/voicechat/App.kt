package com.rapsstar.voicechat

import android.app.Application

/** Menyambung Firebase sekali saat aplikasi dibuka. */
class App : Application() {
    override fun onCreate() {
        super.onCreate()
        RapsFirebase.init(this)
    }
}
