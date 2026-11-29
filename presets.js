// Sanitized, realistic Cisco switch demo configurations for workshop demonstrations.
// Contains zero real credentials, personal identifiers, or customer secrets.
(function (root) {
  'use strict';

  const PRESETS = {
  sg300ShowTech: {
    id: 'sg300ShowTech',
    label: 'Cisco SG300-28 (show tech m/ Live Status & LLDP)',
    subtitle: '28x GbE + LAG + SVI + Live Link-status, LLDP-naboer, RSTP og trafikk-tellere',
    config: `lab-dist-sw01#show tech
------------------ show system ------------------
System Description:                       28-Port Gigabit Managed Switch
System Up Time (days,hour:min:sec):       45,08:20:00
System Contact:                           netops@example.invalid
System Name:                              lab-dist-sw01
System Location:                          Lab Rack A01

------------------ show version ------------------
SW version    1.4.11.5 ( date  15-Jan-2024 time  10:00:00 )
Boot version    1.3.5.06 ( date  10-Nov-2022 time  09:00:00 )
HW version    V02
------------------ show system mode ------------------

Feature                 State
-------------------     ---------
Mode:                   Router

------------------ show running-config ------------------
config-file-header
lab-dist-sw01
v1.4.11.5 / R800_LAB_1_4
CLI v1.0
set system mode router
!
no cdp appliance-tlv enable
spanning-tree bpdu filtering
port jumbo-frame
vlan database
vlan 10,20,30,40,50,60,99,100,110,200,300-302,500-502,600,999
vlan 1101-1105
exit
hostname lab-dist-sw01
ip ssh server
snmp-server server
snmp-server location "Lab Rack A01"
clock timezone CET 1
sntp unicast client enable
sntp server 192.0.2.10 poll
!
interface vlan 1
 ip address 192.0.2.20 255.255.255.0
 no ip address dhcp
!
interface vlan 10
 name Klient_LAN
 ip address 172.16.10.2 255.255.255.0
!
interface vlan 20
 name Voice_VoIP
!
interface vlan 30
 name Corp_WiFi
!
interface vlan 40
 name Guest_Nett
!
interface vlan 50
 name IoT_Sensornett
 ip address 172.16.50.2 255.255.255.0
!
interface vlan 60
 name Mgmt_Nettverk
!
interface vlan 99
 name Switch_Mgmt
!
interface vlan 100
 name WAN_Transit_A
!
interface vlan 110
 name FW_OutOfBand
!
interface vlan 200
 name Kamera_Sikkerhet
!
interface vlan 300
 name "WAN Transit B"
!
interface vlan 301
 name "Lab MPLS Link"
!
interface vlan 302
 name "AP Mgmt Nett"
!
interface vlan 500
 name "App Cluster"
 ip address 172.16.150.2 255.255.255.0
!
interface vlan 501
 name "Storage Nett A"
!
interface vlan 502
 name "Storage Nett B"
 ip address 172.16.152.2 255.255.255.0
!
interface vlan 600
 name Backup_Lagring
 ip address 172.16.160.2 255.255.255.0
!
interface vlan 999
 name Parkert_Ubrukt
!
interface vlan 1101
 name Container_Node_01
 ip address 198.51.100.2 255.255.255.248
!
interface vlan 1102
 name Container_Node_02
!
interface vlan 1103
 name Container_Node_03
!
interface vlan 1104
 name Container_Node_04
!
interface vlan 1105
 name Container_Node_05
!
interface gigabitethernet1
 description "Sensor Gateway 01"
 switchport mode access
 switchport access vlan 50
!
interface gigabitethernet2
 description Storage-Node-01
 switchport mode access
 switchport access vlan 600
!
interface gigabitethernet3
 description "Storage-Node-02 eth1"
 switchport mode access
 switchport access vlan 600
!
interface gigabitethernet4
 description "Access-Switch Etg1"
 switchport trunk allowed vlan add 10,20,30,40,50,60,300,500-502,600
 switchport trunk allowed vlan add 1101-1105
!
interface gigabitethernet5
 description WiFi_AP_01
 switchport trunk allowed vlan add 30,40,60,302
!
interface gigabitethernet6
 description "WAN CPE Modem"
 spanning-tree disable
 switchport trunk native vlan 100
 no lldp transmit
!
interface gigabitethernet7
 description LEDIG
 switchport mode access
!
interface gigabitethernet8
 description "FW-Node-B OOB-MGMT"
 spanning-tree bpduguard enable
 switchport mode access
 switchport access vlan 110
!
interface gigabitethernet9
 description "FW-Node-A WAN-Uplink"
 spanning-tree bpduguard enable
 switchport trunk allowed vlan add 100
!
interface gigabitethernet10
 description Temp_Sensor_Rack
 switchport mode access
 switchport access vlan 50
!
interface gigabitethernet11
 description "Hypervisor-01"
 switchport trunk allowed vlan add 10,20,30,40,50,60,100,110,200
 switchport trunk allowed vlan add 300-302,500-502,600,1101-1105
!
interface gigabitethernet12
 description "Hypervisor-02"
 switchport trunk allowed vlan add 10,20,30,40,50,60,100,110,200
 switchport trunk allowed vlan add 300-302,500-502,600,1101-1105
!
interface gigabitethernet13
 description "Moterom A1"
 switchport mode access
 switchport access vlan 10
!
interface gigabitethernet14
 description "Hypervisor-03"
 switchport trunk allowed vlan add 10,20,30,40,50,60,100,110,200
 switchport trunk allowed vlan add 300-302,500-502,600,1101-1105
!
interface gigabitethernet15
 description "Hypervisor-04"
 switchport trunk allowed vlan add 10,20,30,40,50,60,100,110,200
 switchport trunk allowed vlan add 300-302,500-502,600,1101-1105
!
interface gigabitethernet16
 description "Video Server 01"
 switchport mode access
 switchport access vlan 200
!
interface gigabitethernet17
 description "Arbeidsplass B12"
 switchport mode access
 switchport access vlan 10
!
interface gigabitethernet18
 shutdown
 description LEDIG
 switchport mode access
 switchport access vlan 999
!
interface gigabitethernet19
 description "Test-Hypervisor-05"
 spanning-tree disable
 switchport trunk allowed vlan add 10,30,40,50,60,200,500-502,600
 switchport trunk allowed vlan add 1101-1105
!
interface gigabitethernet20
 description "FW-Node-A OOB-MGMT"
 spanning-tree disable
 spanning-tree portfast
 spanning-tree bpduguard enable
 switchport mode access
 switchport access vlan 110
!
interface gigabitethernet21
 description "FW-Node-B WAN-Backup"
 switchport mode access
 switchport access vlan 100
!
interface gigabitethernet22
 description Storage-Archive-03
 switchport mode access
 switchport access vlan 600
!
interface gigabitethernet23
 flowcontrol auto
 description "FW-Node-A Port6 - bond1"
!
interface gigabitethernet24
 description "FW-Node-A Port6 - bond1"
 channel-group 6 mode auto
!
interface gigabitethernet25
 description "FW-Node-A Port5 - bond1"
 spanning-tree bpduguard enable
 channel-group 6 mode auto
!
interface gigabitethernet26
 description "FW-Node-A Port8 - bond1"
 spanning-tree bpduguard enable
!
interface gigabitethernet27
 description "FW-Node-B Port5 - bond1"
 spanning-tree bpduguard enable
!
interface gigabitethernet28
 description "FW-Node-B Port6 - bond1"
 spanning-tree bpduguard enable
 channel-group 5 mode auto
!
interface Port-channel1
 shutdown
 description "Reserve LAG 1"
!
interface Port-channel2
 shutdown
 description Storage-LAG-02
 switchport mode access
 switchport access vlan 600
!
interface Port-channel5
 description "FW-Node-B Inside Trunk - bond1"
 spanning-tree bpduguard enable
 switchport trunk allowed vlan add 10,20,30,40,50,60,100,110,200
 switchport trunk allowed vlan add 300-302,500-502,600,1101-1105
!
interface Port-channel6
 flowcontrol auto
 description "FW-Node-A Inside Trunk - bond1"
 spanning-tree bpduguard enable
 switchport trunk allowed vlan add 10,20,30,40,50,60,100,110,200
 switchport trunk allowed vlan add 300-302,500-502,600,1101-1105
 switchport protected-port
!
exit
ip default-gateway 192.0.2.1
------------------ show interfaces status ------------------
                                             Flow Link          Back   Mdix
Port     Type         Duplex  Speed Neg      ctrl State       Pressure Mode
-------- ------------ ------  ----- -------- ---- ----------- -------- -------
gi1      1G-Copper    Full    100   Enabled  Off  Up          Disabled On
gi2      1G-Copper      --      --     --     --  Down           --     --
gi3      1G-Copper      --      --     --     --  Down           --     --
gi4      1G-Copper    Full    1000  Enabled  Off  Up          Disabled On
gi5      1G-Copper      --      --     --     --  Down           --     --
gi6      1G-Copper    Full    1000  Enabled  Off  Up          Disabled On
gi7      1G-Copper      --      --     --     --  Down           --     --
gi8      1G-Copper    Full    1000  Enabled  Off  Up          Disabled On
gi9      1G-Copper    Full    1000  Enabled  Off  Up          Disabled On
gi10     1G-Copper      --      --     --     --  Down           --     --
gi11     1G-Copper      --      --     --     --  Down           --     --
gi12     1G-Copper    Full    1000  Enabled  Off  Up          Disabled On
gi13     1G-Copper      --      --     --     --  Down           --     --
gi14     1G-Copper    Full    1000  Enabled  Off  Up          Disabled Off
gi15     1G-Copper    Full    1000  Enabled  Off  Up          Disabled Off
gi16     1G-Copper      --      --     --     --  Down           --     --
gi17     1G-Copper      --      --     --     --  Down           --     --
gi18     1G-Copper      --      --     --     --  Down           --     --
gi19     1G-Copper    Full    1000  Enabled  Off  Up          Disabled On
gi20     1G-Copper    Full    1000  Enabled  Off  Up          Disabled Off
gi21     1G-Copper    Full    1000  Enabled  Off  Up          Disabled On
gi22     1G-Copper      --      --     --     --  Down           --     --
gi23     1G-Copper      --      --     --     --  Down           --     --
gi24     1G-Copper      --      --     --     --  Down           --     --
gi25     1G-Copper      --      --     --     --  Down           --     --
gi26     1G-Copper    Full    1000  Enabled  Off  Up          Disabled Off
gi27     1G-Combo-C   Full    1000  Enabled  Off  Up          Disabled On
gi28     1G-Combo-C   Full    1000  Enabled  Off  Up          Disabled On

                                          Flow    Link
Ch       Type    Duplex  Speed  Neg      control  State
-------- ------- ------  -----  -------- -------  -----------
Po1         --     --      --      --       --    Not Present
Po2         --     --      --      --       --    Not Present
Po5      1G      Full    1000   Enabled  Off      Up
Po6         --     --      --      --       --    Down
------------------ show interfaces port-channel ------------------
Channel  Ports
-------  -----
Po1
Po2
Po5      Active: gi28
Po6      Non-candidate: gi24-25
------------------ spanning tree info ------------------
Spanning tree enabled mode RSTP
This switch is the root

Interfaces
  Name     State   Prio.Nbr    Cost    Sts   Role PortFast       Type
--------- -------- --------- -------- ------ ---- -------- -----------------
   gi1    enabled   128.49    200000   Frw   Desg   Yes       P2P (RSTP)
   gi4    enabled   128.52    20000    Frw   Desg   Yes       P2P (RSTP)
   gi6    disabled  128.54    20000    Dsbl  Dsbl    No            -
   gi8    enabled   128.56    20000    Frw   Desg   Yes       P2P (RSTP)
   gi9    enabled   128.57    20000    Frw   Desg   Yes       P2P (RSTP)
  gi12    enabled   128.60    20000    Frw   Desg   Yes       P2P (RSTP)
  gi14    enabled   128.62    20000    Frw   Desg   Yes       P2P (RSTP)
  gi15    enabled   128.63    20000    Frw   Desg   Yes       P2P (RSTP)
  gi19    disabled  128.67    20000    Dsbl  Dsbl    No            -
  gi20    disabled  128.68    20000    Dsbl  Dsbl    No            -
  gi21    enabled   128.69    20000    Frw   Desg   Yes       P2P (RSTP)
  gi26    enabled   128.74    20000    Frw   Desg   Yes       P2P (RSTP)
  gi27    enabled   128.75    20000    Frw   Desg   Yes       P2P (RSTP)
   Po5    enabled  128.1004   20000    Frw   Desg   Yes       P2P (RSTP)
   Po6    enabled  128.1005   20000    Dsbl  Dsbl    No            -
------------------ show lldp neighbors  ------------------
  Port        Device ID        Port ID       System Name    Capabilities  TTL
--------- ----------------- ------------- ----------------- ------------ -----
gi4       00:00:5e:00:53:11    Port 1         ACC-SW-ETG1        B        108
gi14      00:00:5e:00:53:21    eno1           hv-node03.lab      B,R      120
gi15      00:00:5e:00:53:22    eno1           hv-node04.lab      B,R      120
------------------ show interfaces counters ------------------
      Port       InUcastPkts  InMcastPkts  InBcastPkts    InOctets
---------------- ------------ ------------ ------------ ------------
      gi1          1200500        400         12000      250000000
      gi4         180000000     1200000       950000     84000000000
      gi6         950000000      800000        1000     150000000000
                                                        4
      gi8             0            1           5000        640000
      gi9         210000000       90000       200000     92000000000
      gi12        640000000      400000      12000000   410000000000
      gi14        820000000      600000      15000000   620000000000
      gi15        910000000       20000        10000    730000000000
      gi19         50000000       10000       400000     18000000000
      gi21          1500000         0            50       140000000
      gi26            0            20           2           1800
      gi27            0          40000          0          5200000
      gi28          10000        40000          1          8400000

      Port       OutUcastPkts OutMcastPkts OutBcastPkts  OutOctets
---------------- ------------ ------------ ------------ ------------
      gi1          1300000      1100000      14000000    1800000000
      gi4         310000000     1500000      25000000   290000000000
      gi6         960000000      40000         8000     180000000000
                                                        2
      gi8            150         500000      1200000     120000000
      gi9         340000000      800000      1500000    310000000000
      gi12        890000000     2400000      21000000   540000000000
      gi14        940000000     2100000      19000000   680000000000
      gi15        410000000     2800000      30000000    95000000000
      gi19         65000000     1900000      22000000    28000000000
      gi20            0          50000          0          6400000
      gi21          1400000     1200000       8500000    1100000000
      gi26           150         500000      1200000     120000000
      gi27            50         480000      1100000     115000000
      gi28          25000       2900000      31000000    4200000000
------------------ show cpu utilization ------------------
CPU utilization
---------------
five seconds: 8%; one minute: 14%; five minutes: 19%`
  },

  sg300: {
    id: 'sg300',
    label: 'Cisco SG300-28 (kun running-config)',
    subtitle: '28x GbE + 4x Port-Channel + SVI-er (ren running-config)',
    config: `config-file-header
lab-dist-sw01
v1.4.11.5 / R800_LAB_1_4
CLI v1.0
set system mode router
!
no cdp appliance-tlv enable
spanning-tree bpdu filtering
port jumbo-frame
vlan database
vlan 10,20,30,40,50,60,99,100,110,200,300-302,500-502,600,999
vlan 1101-1105
exit
hostname lab-dist-sw01
ip ssh server
snmp-server server
snmp-server location "Lab Rack A01"
clock timezone CET 1
sntp unicast client enable
sntp server 192.0.2.10 poll
!
interface vlan 1
 ip address 192.0.2.20 255.255.255.0
 no ip address dhcp
!
interface vlan 10
 name Klient_LAN
 ip address 172.16.10.2 255.255.255.0
!
interface vlan 20
 name Voice_VoIP
!
interface vlan 30
 name Corp_WiFi
!
interface vlan 40
 name Guest_Nett
!
interface vlan 50
 name IoT_Sensornett
 ip address 172.16.50.2 255.255.255.0
!
interface vlan 60
 name Mgmt_Nettverk
!
interface vlan 99
 name Switch_Mgmt
!
interface vlan 100
 name WAN_Transit_A
!
interface vlan 110
 name FW_OutOfBand
!
interface vlan 200
 name Kamera_Sikkerhet
!
interface vlan 300
 name "WAN Transit B"
!
interface vlan 301
 name "Lab MPLS Link"
!
interface vlan 302
 name "AP Mgmt Nett"
!
interface vlan 500
 name "App Cluster"
 ip address 172.16.150.2 255.255.255.0
!
interface vlan 501
 name "Storage Nett A"
!
interface vlan 502
 name "Storage Nett B"
 ip address 172.16.152.2 255.255.255.0
!
interface vlan 600
 name Backup_Lagring
 ip address 172.16.160.2 255.255.255.0
!
interface vlan 999
 name Parkert_Ubrukt
!
interface vlan 1101
 name Container_Node_01
 ip address 198.51.100.2 255.255.255.248
!
interface vlan 1102
 name Container_Node_02
!
interface vlan 1103
 name Container_Node_03
!
interface vlan 1104
 name Container_Node_04
!
interface vlan 1105
 name Container_Node_05
!
interface gigabitethernet1
 description "Sensor Gateway 01"
 switchport mode access
 switchport access vlan 50
!
interface gigabitethernet2
 description Storage-Node-01
 switchport mode access
 switchport access vlan 600
!
interface gigabitethernet3
 description "Storage-Node-02 eth1"
 switchport mode access
 switchport access vlan 600
!
interface gigabitethernet4
 description "Access-Switch Etg1"
 switchport trunk allowed vlan add 10,20,30,40,50,60,300,500-502,600
 switchport trunk allowed vlan add 1101-1105
!
interface gigabitethernet5
 description WiFi_AP_01
 switchport trunk allowed vlan add 30,40,60,302
!
interface gigabitethernet6
 description "WAN CPE Modem"
 spanning-tree disable
 switchport trunk native vlan 100
 no lldp transmit
!
interface gigabitethernet7
 description LEDIG
 switchport mode access
!
interface gigabitethernet8
 description "FW-Node-B OOB-MGMT"
 spanning-tree bpduguard enable
 switchport mode access
 switchport access vlan 110
!
interface gigabitethernet9
 description "FW-Node-A WAN-Uplink"
 spanning-tree bpduguard enable
 switchport trunk allowed vlan add 100
!
interface gigabitethernet10
 description Temp_Sensor_Rack
 switchport mode access
 switchport access vlan 50
!
interface gigabitethernet11
 description "Hypervisor-01"
 switchport trunk allowed vlan add 10,20,30,40,50,60,100,110,200
 switchport trunk allowed vlan add 300-302,500-502,600,1101-1105
!
interface gigabitethernet12
 description "Hypervisor-02"
 switchport trunk allowed vlan add 10,20,30,40,50,60,100,110,200
 switchport trunk allowed vlan add 300-302,500-502,600,1101-1105
!
interface gigabitethernet13
 description "Moterom A1"
 switchport mode access
 switchport access vlan 10
!
interface gigabitethernet14
 description "Hypervisor-03"
 switchport trunk allowed vlan add 10,20,30,40,50,60,100,110,200
 switchport trunk allowed vlan add 300-302,500-502,600,1101-1105
!
interface gigabitethernet15
 description "Hypervisor-04"
 switchport trunk allowed vlan add 10,20,30,40,50,60,100,110,200
 switchport trunk allowed vlan add 300-302,500-502,600,1101-1105
!
interface gigabitethernet16
 description "Video Server 01"
 switchport mode access
 switchport access vlan 200
!
interface gigabitethernet17
 description "Arbeidsplass B12"
 switchport mode access
 switchport access vlan 10
!
interface gigabitethernet18
 shutdown
 description LEDIG
 switchport mode access
 switchport access vlan 999
!
interface gigabitethernet19
 description "Test-Hypervisor-05"
 spanning-tree disable
 switchport trunk allowed vlan add 10,30,40,50,60,200,500-502,600
 switchport trunk allowed vlan add 1101-1105
!
interface gigabitethernet20
 description "FW-Node-A OOB-MGMT"
 spanning-tree disable
 spanning-tree portfast
 spanning-tree bpduguard enable
 switchport mode access
 switchport access vlan 110
!
interface gigabitethernet21
 description "FW-Node-B WAN-Backup"
 switchport mode access
 switchport access vlan 100
!
interface gigabitethernet22
 description Storage-Archive-03
 switchport mode access
 switchport access vlan 600
!
interface gigabitethernet23
 flowcontrol auto
 description "FW-Node-A Port6 - bond1"
!
interface gigabitethernet24
 description "FW-Node-A Port6 - bond1"
 channel-group 6 mode auto
!
interface gigabitethernet25
 description "FW-Node-A Port5 - bond1"
 spanning-tree bpduguard enable
 channel-group 6 mode auto
!
interface gigabitethernet26
 description "FW-Node-A Port8 - bond1"
 spanning-tree bpduguard enable
!
interface gigabitethernet27
 description "FW-Node-B Port5 - bond1"
 spanning-tree bpduguard enable
!
interface gigabitethernet28
 description "FW-Node-B Port6 - bond1"
 spanning-tree bpduguard enable
 channel-group 5 mode auto
!
interface Port-channel1
 shutdown
 description "Reserve LAG 1"
!
interface Port-channel2
 shutdown
 description Storage-LAG-02
 switchport mode access
 switchport access vlan 600
!
interface Port-channel5
 description "FW-Node-B Inside Trunk - bond1"
 spanning-tree bpduguard enable
 switchport trunk allowed vlan add 10,20,30,40,50,60,100,110,200
 switchport trunk allowed vlan add 300-302,500-502,600,1101-1105
!
interface Port-channel6
 flowcontrol auto
 description "FW-Node-A Inside Trunk - bond1"
 spanning-tree bpduguard enable
 switchport trunk allowed vlan add 10,20,30,40,50,60,100,110,200
 switchport trunk allowed vlan add 300-302,500-502,600,1101-1105
 switchport protected-port
!
exit
ip default-gateway 192.0.2.1`
  },

  catalyst9300: {
    id: 'catalyst9300',
    label: 'Cisco Catalyst C9300-24P (IOS-XE)',
    subtitle: '24x PoE+ Access + 4x 10G SFP+ Uplinks + LACP + 802.1X/Voice',
    config: `------------------ show running-config ------------------
!
version 17.9
service timestamps debug datetime msec
service timestamps log datetime msec
service password-encryption
!
hostname LAB-ACC-SW01
!
spanning-tree mode rapid-pvst
spanning-tree extend system-id
ip dhcp snooping vlan 10,20,30,40
ip dhcp snooping
!
vlan 10
 name Bruker_LAN
!
vlan 20
 name Voice_VoIP
!
vlan 30
 name WiFi_Corp
!
vlan 40
 name Guest_Internet
!
vlan 50
 name Printer_IoT
!
vlan 99
 name Nettverk_Mgmt
!
vlan 999
 name Blackhole_Unused
!
interface Port-channel1
 description UPLINK_CORE_SW01_LACP
 switchport mode trunk
 switchport trunk native vlan 99
 switchport trunk allowed vlan 10,20,30,40,50,99
 switchport nonegotiate
 ip dhcp snooping trust
 ip arp inspection trust
!
interface GigabitEthernet1/0/1
 description Arbeidsplass_101
 switchport mode access
 switchport access vlan 10
 switchport voice vlan 20
 spanning-tree portfast
 spanning-tree bpduguard enable
!
interface GigabitEthernet1/0/2
 description Arbeidsplass_102
 switchport mode access
 switchport access vlan 10
 switchport voice vlan 20
 spanning-tree portfast
 spanning-tree bpduguard enable
!
interface GigabitEthernet1/0/3
 description Arbeidsplass_103_8021X
 switchport mode access
 switchport access vlan 10
 switchport voice vlan 20
 authentication host-mode multi-domain
 authentication port-control auto
 mab
 dot1x pae authenticator
 spanning-tree portfast
 spanning-tree bpduguard enable
!
interface GigabitEthernet1/0/4
 description Arbeidsplass_104
 switchport mode access
 switchport access vlan 10
 switchport voice vlan 20
 spanning-tree portfast
 spanning-tree bpduguard enable
!
interface GigabitEthernet1/0/5
 description Printer_MFP_Etg2
 switchport mode access
 switchport access vlan 50
 switchport port-security
 switchport port-security maximum 2
 switchport port-security violation restrict
 switchport port-security mac-address sticky
 power inline never
 spanning-tree portfast
 spanning-tree bpduguard enable
!
interface GigabitEthernet1/0/6
 description Moterom_Skjerm_01
 switchport mode access
 switchport access vlan 50
 spanning-tree portfast
 spanning-tree bpduguard enable
!
interface GigabitEthernet1/0/7
 description LEDIG_PORT
 switchport mode access
!
interface GigabitEthernet1/0/8
 description LEDIG_PORT
 switchport mode access
!
interface GigabitEthernet1/0/9
 description WiFi_AP_Etg2_Nord
 switchport mode trunk
 switchport trunk native vlan 99
 switchport trunk allowed vlan 30,40,99
 spanning-tree portfast trunk
!
interface GigabitEthernet1/0/10
 description WiFi_AP_Etg2_Sor
 switchport mode trunk
 switchport trunk native vlan 99
 switchport trunk allowed vlan 30,40,99
 spanning-tree portfast trunk
!
interface GigabitEthernet1/0/11
 description Sikret_Ubrukt
 switchport mode access
 switchport access vlan 999
 shutdown
 spanning-tree bpduguard enable
!
interface GigabitEthernet1/0/12
 description Sikret_Ubrukt
 switchport mode access
 switchport access vlan 999
 shutdown
 spanning-tree bpduguard enable
!
interface GigabitEthernet1/0/13
 description Arbeidsplass_113
 switchport mode access
 switchport access vlan 10
 spanning-tree portfast
 spanning-tree bpduguard enable
!
interface GigabitEthernet1/0/14
 description Arbeidsplass_114
 switchport mode access
 switchport access vlan 10
 spanning-tree portfast
 spanning-tree bpduguard enable
!
interface GigabitEthernet1/0/15
 description Arbeidsplass_115
 switchport mode access
 switchport access vlan 10
!
interface GigabitEthernet1/0/16
 description Arbeidsplass_116
 switchport mode access
 switchport access vlan 10
!
interface GigabitEthernet1/0/17
 description Kortleser_Dor_01
 switchport mode access
 switchport access vlan 50
 spanning-tree portfast
 spanning-tree bpduguard enable
!
interface GigabitEthernet1/0/18
 description Kamera_Inngang_01
 switchport mode access
 switchport access vlan 50
 power inline auto
 spanning-tree portfast
 spanning-tree bpduguard enable
!
interface GigabitEthernet1/0/19
 shutdown
 description Sikret_Ubrukt
 switchport mode access
 switchport access vlan 999
!
interface GigabitEthernet1/0/20
 shutdown
 description Sikret_Ubrukt
 switchport mode access
 switchport access vlan 999
!
interface GigabitEthernet1/0/21
 shutdown
 description Sikret_Ubrukt
 switchport mode access
 switchport access vlan 999
!
interface GigabitEthernet1/0/22
 shutdown
 description Sikret_Ubrukt
 switchport mode access
 switchport access vlan 999
!
interface GigabitEthernet1/0/23
 description Lokalt_Mgmt_Uttak
 switchport mode access
 switchport access vlan 99
 spanning-tree portfast
 spanning-tree bpduguard enable
!
interface GigabitEthernet1/0/24
 description Midlertidig_Labswitch
 switchport mode trunk
 switchport trunk allowed vlan 10,30,40,99
!
interface TenGigabitEthernet1/1/1
 description LAB-CORE-SW01_Te1/1/1
 switchport mode trunk
 switchport trunk native vlan 99
 switchport trunk allowed vlan 10,20,30,40,50,99
 switchport nonegotiate
 ip dhcp snooping trust
 ip arp inspection trust
 channel-group 1 mode active
!
interface TenGigabitEthernet1/1/2
 description LAB-CORE-SW02_Te1/1/1
 switchport mode trunk
 switchport trunk native vlan 99
 switchport trunk allowed vlan 10,20,30,40,50,99
 switchport nonegotiate
 ip dhcp snooping trust
 ip arp inspection trust
 channel-group 1 mode active
!
interface TenGigabitEthernet1/1/3
 description Reserve_10G_SFP+
 shutdown
!
interface TenGigabitEthernet1/1/4
 description Reserve_10G_SFP+
 shutdown
!
interface Vlan99
 description Switch_Management_SVI
 ip address 192.0.2.11 255.255.255.0
 no ip redirects
 no ip proxy-arp
!
ip default-gateway 192.0.2.1
end
------------------ show version ------------------
Cisco IOS XE Software, Version 17.09.04a
Model Number                       : C9300-24P
------------------ show interfaces status ------------------
Port         Name               Status       Vlan       Duplex  Speed Type
Gi1/0/1      Arbeidsplass_101   connected    10         a-full  a-1000 10/100/1000BaseTX
Gi1/0/2      Arbeidsplass_102   connected    10         a-full  a-1000 10/100/1000BaseTX
Gi1/0/3      Arbeidsplass_103_8 connected    10         a-full  a-1000 10/100/1000BaseTX
Gi1/0/4      Arbeidsplass_104   notconnect   10           auto    auto 10/100/1000BaseTX
Gi1/0/5      Printer_MFP_Etg2   connected    50         a-full   a-100 10/100/1000BaseTX
Gi1/0/6      Moterom_Skjerm_01  connected    50         a-full  a-1000 10/100/1000BaseTX
Gi1/0/7      LEDIG_PORT         notconnect   1            auto    auto 10/100/1000BaseTX
Gi1/0/8      LEDIG_PORT         notconnect   1            auto    auto 10/100/1000BaseTX
Gi1/0/9      WiFi_AP_Etg2_Nord  connected    trunk      a-full  a-1000 10/100/1000BaseTX
Gi1/0/10     WiFi_AP_Etg2_Sor   connected    trunk      a-full  a-1000 10/100/1000BaseTX
Gi1/0/11     Sikret_Ubrukt      disabled     999          auto    auto 10/100/1000BaseTX
Gi1/0/12     Sikret_Ubrukt      disabled     999          auto    auto 10/100/1000BaseTX
Gi1/0/13     Arbeidsplass_113   connected    10         a-full  a-1000 10/100/1000BaseTX
Gi1/0/14     Arbeidsplass_114   notconnect   10           auto    auto 10/100/1000BaseTX
Gi1/0/15     Arbeidsplass_115   connected    10         a-full  a-1000 10/100/1000BaseTX
Gi1/0/16     Arbeidsplass_116   connected    10         a-full  a-1000 10/100/1000BaseTX
Gi1/0/17     Kortleser_Dor_01   connected    50         a-full   a-100 10/100/1000BaseTX
Gi1/0/18     Kamera_Inngang_01  connected    50         a-full  a-1000 10/100/1000BaseTX
Gi1/0/19     Sikret_Ubrukt      disabled     999          auto    auto 10/100/1000BaseTX
Gi1/0/20     Sikret_Ubrukt      disabled     999          auto    auto 10/100/1000BaseTX
Gi1/0/21     Sikret_Ubrukt      disabled     999          auto    auto 10/100/1000BaseTX
Gi1/0/22     Sikret_Ubrukt      disabled     999          auto    auto 10/100/1000BaseTX
Gi1/0/23     Lokalt_Mgmt_Uttak  notconnect   99           auto    auto 10/100/1000BaseTX
Gi1/0/24     Midlertidig_Labswi err-disabled trunk        auto    auto 10/100/1000BaseTX
Te1/1/1      LAB-CORE-SW01_Te1/ connected    trunk      a-full    10G SFP-10GBase-SR
Te1/1/2      LAB-CORE-SW02_Te1/ connected    trunk      a-full    10G SFP-10GBase-SR
Te1/1/3      Reserve_10G_SFP+   disabled     1            auto    auto Not Present
Te1/1/4      Reserve_10G_SFP+   disabled     1            auto    auto Not Present
Po1          UPLINK_CORE_SW01_L connected    trunk      a-full    10G Po1
------------------ show errdisable interfaces ------------------
Gi1/0/24   bpduguard
------------------ show cdp neighbors ------------------
Device ID        Local Intrfce     Holdtme    Capability  Platform  Port ID
SEP00005E005301  Gi1/0/1           152              H P   IP Phone  Port 1
SEP00005E005302  Gi1/0/2           164              H P   IP Phone  Port 1
WIFI-AP-01       Gi1/0/9           140             T B I  CW9164I   GigabitEthernet0
WIFI-AP-02       Gi1/0/10          155             T B I  CW9164I   GigabitEthernet0
LAB-CORE-SW01    Te1/1/1           171             R S I  C9500-24Y TenGigabitEthernet1/0/11
LAB-CORE-SW02    Te1/1/2           168             R S I  C9500-24Y TenGigabitEthernet1/0/11`
  }
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { PRESETS };
  }
  if (root) {
    root.CiscoPresets = { PRESETS };
  }
})(typeof window !== 'undefined' ? window : globalThis);
