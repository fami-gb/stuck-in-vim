// '@' start, '*' gem, '#' wall. par = solver's minimum keystrokes; test.mjs checks it stays in sync.
export const LEVELS = [
  {
    name: 'hjkl',
    hint: 'h ← / j ↓ / k ↑ / l → で動いて * を全部集めよう',
    par: 18,
    allow: 'hjkl',
    map: `
###########
#@   #   *#
# ## # ####
#  *     *#
###########`,
  },
  {
    name: 'count',
    hint: '数字を先に打つと繰り返せる: 8l, 3j …',
    par: 7,
    allow: 'hjkl#',
    map: `
######################
#@                  *#
#  ################  #
#*                  *#
######################`,
  },
  {
    name: 'word',
    hint: 'w 次の単語の頭 / e 単語の終わり / b 前の単語の頭',
    par: 6,
    allow: 'hjkl#wbeWBE',
    map: `
##################################
#@ the quick brown fox jumps     #
#                                #
#  over *the lazy dog's back*    #
#                                #
#  vim is a text editor  *       #
##################################`,
  },
  {
    name: 'line',
    hint: '0 行頭 / ^ 最初の文字 / $ 行末',
    par: 4,
    allow: 'hjkl#wbeWBE0^$',
    map: `
##############################
#*   left  ............ right*#
# ########################## #
#      start@    and    end* #
##############################`,
  },
  {
    name: 'find',
    hint: 'f{文字} で右の文字へ / F{文字} 左へ / t, T はその手前。; で繰り返し',
    par: 9,
    allow: 'hjkl#wbeWBE0^$fFtT;,',
    map: `
##########################################
#@ jump|to|the|pipe|then*find|the|star   #
#                                        #
#  abc*xyz  ===  qwe*rty  ===  zxc*vbn   #
##########################################`,
  },
  {
    name: 'gg / G',
    hint: 'gg 先頭行 / G 最終行 / 5G で5行目へ',
    par: 2,
    allow: 'hjkl#wbeWBE0^$fFtT;,gG',
    map: `
####################
#  *top            #
#  ############## ##
#                  #
## #################
#@      middle     #
## ##################
#                  #
#  ############## ##
#  *bottom         #
####################`,
  },
  {
    name: 'free',
    hint: 'ここまでの全部を使って最短手数を目指そう',
    par: 7,
    allow: 'hjkl#wbeWBE0^$fFtT;,gG',
    map: `
############################################
#@  function main() {                      #
#     let x = *answer + 42;                #
#     if (x > 0) return x;      *          #
#   }                                      #
#                                          #
#   ####################################   #
#   # const   *stars = ["a", "b"];     #   #
#   ####################################   #
#                                    *     #
############################################`,
  },
];
