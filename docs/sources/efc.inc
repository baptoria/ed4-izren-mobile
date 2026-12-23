// SPDX-License-Identifier: GPL-2.0-only
static int efc_number(const char *name) {
    if(!name) return -1;
    const char *leaf=strrchr(name,'\\');
    if(!leaf || leaf-name<6 || strncasecmp(leaf-6,"EFFECT",6) ||
       (leaf-name>6 && leaf[-7]!='\\') || strlen(++leaf)!=7 ||
       strcasecmp(leaf+3,".EFC")) return -1;
    unsigned id=0;
    for(unsigned i=0;i<3;i++) {
        if(leaf[i]<'0' || leaf[i]>'9') return -1;
        id=id*10+leaf[i]-'0';
    }
    return id<=255?int(id):-1;
}

