/* داشبورد المعجن · الخطوط التلاتة
 * Logic for index.html: data, state and renderVals(), which feeds the template. */
(function () {

class MixerDashboard extends AppRuntime.View {
  constructor(p) { super(p); this.state = { askOut: false, out: false }; }
  // الداشبورد صفحة واحدة، فـ«رجوع» و«الرئيسية» رمادي والخروج شغال
  renderVals() {
    return { isOut: this.state.out, inApp: !this.state.out, backTo: '', backAria: 'رجوع خطوة',
      backOff: 'true', backBd: '#E3E1DA', backBg: '#F4F3EF', backFg: '#77756D',
      homeOff: 'true', homeBd: '#E3E1DA', homeBg: '#F4F3EF', homeFg: '#77756D',
      exitAsk: this.state.askOut, askExit: () => this.setState({ askOut: true }), exitNo: () => this.setState({ askOut: false }), comeIn: () => this.setState({ out: false }),
      goBack: () => {}, navHome: () => {}, logout: () => this.setState({ askOut: false, out: true }) };
  }
}

AppRuntime.mount(MixerDashboard, {});

})();
